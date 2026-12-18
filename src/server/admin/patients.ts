import { z } from "zod";
import { audit } from "../audit";
import type { CurrentStaff } from "../auth/session";
import { query, withTransaction } from "../db/pool";
import { upsertPatient } from "../booking/create";
import { normalizePhone } from "../security";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE = 25;

export type PatientRow = { id: string; patient_number: string; full_name: string; phone: string; email: string | null; created_at: Date; upcoming: number; total: number };

export async function searchPatients(q: string | undefined, page = 1): Promise<{ rows: PatientRow[]; total: number; pages: number }> {
  const params: unknown[] = [];
  let where = "";
  if (q?.trim()) {
    params.push(`%${q.trim().replace(/[%_\\]/g, "\\$&")}%`);
    const digits = normalizePhone(q);
    params.push(digits.length >= 5 ? `%${digits}%` : "%no-phone-match%");
    where = "WHERE p.full_name ILIKE $1 OR p.phone_normalized LIKE $2 OR p.phone ILIKE $1 OR p.email ILIKE $1 OR p.patient_number ILIKE $1";
  }
  const total = (await query<{ n: number }>(`SELECT count(*)::int n FROM patients p ${where}`, params)).rows[0].n;
  const rows = await query<PatientRow>(
    `SELECT p.id, p.patient_number, p.full_name, p.phone, p.email, p.created_at,
       (SELECT count(*)::int FROM appointments a WHERE a.patient_id = p.id AND a.starts_at >= now() AND a.status IN ('pending','confirmed')) upcoming,
       (SELECT count(*)::int FROM appointments a WHERE a.patient_id = p.id) total
     FROM patients p ${where} ORDER BY p.created_at DESC LIMIT ${PAGE} OFFSET ${(Math.max(1, page) - 1) * PAGE}`,
    params,
  );
  return { rows: rows.rows, total, pages: Math.max(1, Math.ceil(total / PAGE)) };
}

export type PatientProfile = PatientRow & { staff_notes: string | null; source: string; consent_at: Date | null; preferred_contact: string };
export type PatientAppointment = { id: string; reference: string; status: string; starts_at: Date; service_title: string; dentist_name: string };

/** Reading a patient profile is itself audited (privacy). */
export async function getPatientProfile(staff: CurrentStaff, id: string) {
  if (!UUID.test(id)) return null;
  const p = await query<PatientProfile>(
    "SELECT id, patient_number, full_name, phone, email, created_at, staff_notes, source, consent_at, preferred_contact, 0 upcoming, 0 total FROM patients WHERE id = $1",
    [id],
  );
  if (!p.rows[0]) return null;
  const appts = await query<PatientAppointment>(
    `SELECT a.id, a.reference, a.status, a.starts_at, s.title service_title, d.full_name dentist_name
     FROM appointments a JOIN services s ON s.id = a.service_id JOIN dentists d ON d.id = a.dentist_id
     WHERE a.patient_id = $1 ORDER BY a.starts_at DESC`,
    [id],
  );
  await audit({ actorStaffId: staff.id, actor: "staff", action: "patient_viewed", entity: "patient", entityId: id });
  return { patient: p.rows[0], appointments: appts.rows };
}

export const manualPatientSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(/^[+\d][\d\s()-]{6,19}$/),
  email: z.union([z.email().max(200), z.literal("")]).optional(),
  contactMethod: z.enum(["phone", "whatsapp", "email"]),
  notes: z.string().trim().max(1000).optional(),
});

export async function registerPatient(staff: CurrentStaff, input: z.infer<typeof manualPatientSchema>): Promise<string> {
  return withTransaction(async (c) => {
    // Staff registration records no patient consent; consent_at stays NULL until the patient gives it.
    const id = await upsertPatient(c, { fullName: input.fullName, phone: input.phone, email: input.email || null, contactMethod: input.contactMethod, source: "manual", consent: false });
    if (input.notes) await c.query("UPDATE patients SET staff_notes = $2, updated_at = now() WHERE id = $1", [id, input.notes]);
    await audit({ actorStaffId: staff.id, actor: "staff", action: "patient_registered", entity: "patient", entityId: id }, c);
    return id;
  });
}

export async function updatePatientNotes(staff: CurrentStaff, id: string, notes: string) {
  await query("UPDATE patients SET staff_notes = $2, updated_at = now() WHERE id = $1", [id, notes.slice(0, 1000) || null]);
  await audit({ actorStaffId: staff.id, actor: "staff", action: "patient_notes_updated", entity: "patient", entityId: id });
}
