import { audit } from "../audit";
import { query, withTransaction } from "../db/pool";
import { sha256 } from "../security";
import { dateInTz } from "@/lib/time";
import { getAvailability } from "./availability";
import { SlotUnavailableError } from "./create";

export type Status = "pending" | "confirmed" | "completed" | "cancelled" | "no_show";

const transitions: Record<Status, Status[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["completed", "cancelled", "no_show"],
  completed: [], cancelled: [], no_show: [],
};

export class InvalidTransitionError extends Error {}

export async function changeStatus(id: string, to: Status, actorStaffId: string) {
  await withTransaction(async (c) => {
    const cur = await c.query<{ status: Status }>("SELECT status FROM appointments WHERE id = $1 FOR UPDATE", [id]);
    if (!cur.rows[0]) throw new InvalidTransitionError("Appointment not found");
    if (!transitions[cur.rows[0].status].includes(to)) throw new InvalidTransitionError(`Cannot change ${cur.rows[0].status} to ${to}`);
    await c.query("UPDATE appointments SET status = $2, updated_at = now() WHERE id = $1", [id, to]);
    await audit({ actorStaffId, actor: "staff", action: `status_${to}`, entity: "appointment", entityId: id }, c);
    if (to === "confirmed" || to === "cancelled") {
      const p = await c.query<{ email: string | null }>("SELECT p.email FROM appointments a JOIN patients p ON p.id = a.patient_id WHERE a.id = $1", [id]);
      if (p.rows[0]?.email) await c.query("INSERT INTO notifications (appointment_id, channel, template, recipient) VALUES ($1,'email',$2,$3)", [id, to === "confirmed" ? "booking_confirmed" : "booking_cancelled", p.rows[0].email]);
    }
  });
}

/** Staff reschedule: validated against live availability, protected by the exclusion constraint. */
export async function reschedule(id: string, newStart: Date, actorStaffId: string, now = new Date()) {
  await withTransaction(async (c) => {
    const a = await c.query<{ dentist_id: string; service_id: string; status: Status }>("SELECT dentist_id, service_id, status FROM appointments WHERE id = $1 FOR UPDATE", [id]);
    const row = a.rows[0];
    if (!row || !["pending", "confirmed"].includes(row.status)) throw new InvalidTransitionError("Only active appointments can be rescheduled");
    const avail = await getAvailability({ date: dateInTz(newStart), serviceId: row.service_id, dentistId: row.dentist_id, now, ignoreAppointmentId: id, q: c });
    if (!avail.some((x) => x.slots.some((s) => s.getTime() === newStart.getTime()))) throw new SlotUnavailableError();
    const dur = (await c.query<{ duration_minutes: number }>("SELECT duration_minutes FROM services WHERE id = $1", [row.service_id])).rows[0].duration_minutes;
    await c.query("SAVEPOINT mv");
    try {
      await c.query("UPDATE appointments SET starts_at = $2, ends_at = $3, reschedule_requested_at = NULL, reschedule_note = NULL, updated_at = now() WHERE id = $1", [id, newStart, new Date(newStart.getTime() + dur * 60_000)]);
    } catch (e) {
      if ((e as { code?: string }).code === "23P01") { await c.query("ROLLBACK TO SAVEPOINT mv"); throw new SlotUnavailableError(); }
      throw e;
    }
    await audit({ actorStaffId, actor: "staff", action: "rescheduled", entity: "appointment", entityId: id }, c);
    const pe = await c.query<{ email: string | null }>("SELECT p.email FROM appointments a JOIN patients p ON p.id = a.patient_id WHERE a.id = $1", [id]);
    if (pe.rows[0]?.email) await c.query("INSERT INTO notifications (appointment_id, channel, template, recipient) VALUES ($1,'email','booking_rescheduled',$2)", [id, pe.rows[0].email]);
  });
}

/** Patient self-service: reference + emailed token. These create REQUESTS for staff to action. */
async function findByToken(reference: string, token: string) {
  const r = await query<{ id: string; status: Status }>("SELECT id, status FROM appointments WHERE reference = $1 AND token_hash = $2", [reference.toUpperCase(), sha256(token)]);
  return r.rows[0] ?? null;
}

export async function requestCancel(reference: string, token: string, reason?: string): Promise<boolean> {
  const a = await findByToken(reference, token);
  if (!a || !["pending", "confirmed"].includes(a.status)) return false;
  await query("UPDATE appointments SET cancel_requested_at = now(), cancel_reason = $2, updated_at = now() WHERE id = $1", [a.id, reason?.slice(0, 300) ?? null]);
  await audit({ actor: "patient-web", action: "cancel_requested", entity: "appointment", entityId: a.id });
  await query("INSERT INTO notifications (appointment_id, channel, template, recipient, payload) VALUES ($1,'email','clinic_patient_request','clinic',$2)", [a.id, JSON.stringify({ kind: "cancellation" })]);
  return true;
}

export async function requestReschedule(reference: string, token: string, note: string): Promise<boolean> {
  const a = await findByToken(reference, token);
  if (!a || !["pending", "confirmed"].includes(a.status)) return false;
  await query("UPDATE appointments SET reschedule_requested_at = now(), reschedule_note = $2, updated_at = now() WHERE id = $1", [a.id, note.slice(0, 300)]);
  await audit({ actor: "patient-web", action: "reschedule_requested", entity: "appointment", entityId: a.id });
  await query("INSERT INTO notifications (appointment_id, channel, template, recipient, payload) VALUES ($1,'email','clinic_patient_request','clinic',$2)", [a.id, JSON.stringify({ kind: "reschedule" })]);
  return true;
}

export async function lookupForPatient(reference: string, token: string) {
  const r = await query<{ reference: string; status: Status; starts_at: Date; service: string; cancel_requested_at: Date | null; reschedule_requested_at: Date | null }>(
    `SELECT a.reference, a.status, a.starts_at, s.title AS service, a.cancel_requested_at, a.reschedule_requested_at
     FROM appointments a JOIN services s ON s.id = a.service_id WHERE a.reference = $1 AND a.token_hash = $2`, [reference.toUpperCase(), sha256(token)]);
  return r.rows[0] ?? null;
}
