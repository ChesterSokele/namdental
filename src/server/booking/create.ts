import type { PoolClient } from "pg";
import { z } from "zod";
import { audit } from "../audit";
import { withTransaction } from "../db/pool";
import { appointmentToken, newReference, normalizePhone, sha256 } from "../security";
import { dateInTz } from "@/lib/time";
import { getAvailability } from "./availability";

export const bookingSchema = z.object({
  serviceId: z.uuid(),
  dentistId: z.union([z.uuid(), z.literal("any")]),
  startsAt: z.iso.datetime(),
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(/^[+\d][\d\s()-]{6,19}$/, "Enter a valid phone number"),
  email: z.email().max(200),
  contactMethod: z.enum(["phone", "whatsapp", "email"]),
  note: z.string().trim().max(300).optional().or(z.literal("")),
  consent: z.literal(true, { error: "Consent is required to book" }),
  website: z.string().max(0).optional(), // honeypot
});
export type BookingInput = z.infer<typeof bookingSchema>;

export class SlotUnavailableError extends Error { constructor() { super("That time is no longer available."); } }

export const CONSENT_VERSION = "2026-draft-1";

export async function upsertPatient(c: PoolClient, p: { fullName: string; phone: string; email?: string | null; contactMethod: string; source: "web" | "manual"; consent: boolean }): Promise<string> {
  const norm = normalizePhone(p.phone);
  const found = await c.query<{ id: string }>("SELECT id FROM patients WHERE phone_normalized = $1 AND lower(full_name) = lower($2) LIMIT 1", [norm, p.fullName]);
  if (found.rows[0]) {
    await c.query("UPDATE patients SET email = COALESCE($2, email), preferred_contact = $3, updated_at = now() WHERE id = $1", [found.rows[0].id, p.email ?? null, p.contactMethod]);
    return found.rows[0].id;
  }
  const ins = await c.query<{ id: string }>(
    `INSERT INTO patients (full_name, phone, phone_normalized, email, preferred_contact, consent_at, consent_version, source)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [p.fullName, p.phone, norm, p.email ?? null, p.contactMethod, p.consent ? new Date() : null, p.consent ? CONSENT_VERSION : null, p.source]);
  return ins.rows[0].id;
}

export type CreatedBooking = { id: string; reference: string; token: string; startsAt: Date; endsAt: Date; dentistId: string };

/**
 * Reserve a slot. Nothing is returned (and nothing is notified) unless the INSERT
 * succeeds, i.e. the database exclusion constraint accepted the reservation.
 */
export async function createBooking(
  input: Omit<BookingInput, "website">,
  opts: { status?: "pending" | "confirmed"; actorStaffId?: string; patientId?: string; now?: Date; skipPatientEmail?: boolean } = {},
): Promise<CreatedBooking> {
  const startsAt = new Date(input.startsAt);
  return withTransaction(async (c) => {
    const date = dateInTz(startsAt);
    const avail = await getAvailability({ date, serviceId: input.serviceId, dentistId: input.dentistId === "any" ? null : input.dentistId, now: opts.now, q: c });
    const match = avail.find((a) => a.slots.some((s) => s.getTime() === startsAt.getTime()));
    if (!match) throw new SlotUnavailableError();
    const dur = (await c.query<{ duration_minutes: number }>("SELECT duration_minutes FROM services WHERE id = $1", [input.serviceId])).rows[0].duration_minutes;
    const endsAt = new Date(startsAt.getTime() + dur * 60_000);

    const patientId = opts.patientId ?? (await upsertPatient(c, { fullName: input.fullName, phone: input.phone, email: input.email, contactMethod: input.contactMethod, source: opts.actorStaffId ? "manual" : "web", consent: input.consent }));
    const reference = newReference();
    const token = appointmentToken(reference);
    await c.query("SAVEPOINT reserve");
    try {
      const r = await c.query<{ id: string }>(
        `INSERT INTO appointments (reference, patient_id, dentist_id, service_id, starts_at, ends_at, status, patient_note, token_hash)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
        [reference, patientId, match.dentistId, input.serviceId, startsAt, endsAt, opts.status ?? "pending", input.note || null, sha256(token)]);
      await audit({ actorStaffId: opts.actorStaffId, actor: opts.actorStaffId ? "staff" : "patient-web", action: "appointment_created", entity: "appointment", entityId: r.rows[0].id }, c);
      const confirmed = (opts.status ?? "pending") === "confirmed";
      if (!opts.skipPatientEmail) {
        await c.query("INSERT INTO notifications (appointment_id, channel, template, recipient, payload) VALUES ($1,'email',$2,$3,$4)",
          [r.rows[0].id, confirmed ? "booking_confirmed" : "booking_received", input.email, JSON.stringify({ reference })]);
      }
      if (!opts.actorStaffId) {
        await c.query("INSERT INTO notifications (appointment_id, channel, template, recipient, payload) VALUES ($1,'email','clinic_new_booking','clinic',$2)", [r.rows[0].id, JSON.stringify({ reference })]);
      }
      return { id: r.rows[0].id, reference, token, startsAt, endsAt, dentistId: match.dentistId };
    } catch (e) {
      if ((e as { code?: string }).code === "23P01") { await c.query("ROLLBACK TO SAVEPOINT reserve"); throw new SlotUnavailableError(); }
      throw e;
    }
  });
}
