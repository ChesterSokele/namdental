import type { PoolClient } from "pg";
import { getPool } from "../db/pool";
import { weekdayOf, zonedToUtc, addDays } from "@/lib/time";
import { computeSlots, defaultRules, type BookingRules, type Interval } from "./slots";

type Q = Pick<PoolClient, "query">;

export async function getRules(q: Q = getPool()): Promise<BookingRules> {
  const r = await q.query<{ value: Partial<BookingRules> }>("SELECT value FROM settings WHERE key = 'booking_rules'");
  return { ...defaultRules, ...(r.rows[0]?.value ?? {}) };
}

export type DentistSlots = { dentistId: string; slots: Date[] };

/**
 * Slots per dentist for a service on a date. `ignoreAppointmentId` lets a reschedule
 * ignore the appointment being moved. The DB exclusion constraint remains the final authority.
 */
export async function getAvailability(opts: {
  date: string; serviceId: string; dentistId?: string | null; now?: Date; ignoreAppointmentId?: string; q?: Q;
}): Promise<DentistSlots[]> {
  const q = opts.q ?? getPool();
  const now = opts.now ?? new Date();
  const svc = await q.query<{ duration_minutes: number }>("SELECT duration_minutes FROM services WHERE id = $1 AND active", [opts.serviceId]);
  if (!svc.rows[0]) return [];
  const duration = svc.rows[0].duration_minutes;
  const weekday = weekdayOf(opts.date);
  const rules = await getRules(q);

  const hol = await q.query("SELECT 1 FROM holidays WHERE holiday_date = $1", [opts.date]);
  const clinic = await q.query<{ opens: string; closes: string }>("SELECT opens, closes FROM business_hours WHERE weekday = $1", [weekday]);
  if (hol.rowCount || !clinic.rowCount) return [];

  const dentists = await q.query<{ id: string }>(
    `SELECT d.id FROM dentists d JOIN dentist_services ds ON ds.dentist_id = d.id
     WHERE d.bookable AND ds.service_id = $1 AND ($2::uuid IS NULL OR d.id = $2) ORDER BY d.full_name`,
    [opts.serviceId, opts.dentistId ?? null]);

  const dayStart = zonedToUtc(opts.date, "00:00"), dayEnd = zonedToUtc(addDays(opts.date, 1), "00:00");
  const result: DentistSlots[] = [];
  for (const d of dentists.rows) {
    const avail = await q.query<{ starts: string; ends: string }>("SELECT starts, ends FROM dentist_availability WHERE dentist_id = $1 AND weekday = $2", [d.id, weekday]);
    const off = await q.query<{ s: Date; e: Date }>("SELECT starts_at s, ends_at e FROM time_off WHERE (dentist_id IS NULL OR dentist_id = $1) AND starts_at < $3 AND ends_at > $2", [d.id, dayStart, dayEnd]);
    const busy = await q.query<{ s: Date; e: Date }>(
      "SELECT starts_at s, ends_at e FROM appointments WHERE dentist_id = $1 AND status IN ('pending','confirmed') AND starts_at < $3 AND ends_at > $2 AND ($4::uuid IS NULL OR id <> $4)",
      [d.id, dayStart, dayEnd, opts.ignoreAppointmentId ?? null]);
    const blocked: Interval[] = [...off.rows, ...busy.rows].map((r) => ({ start: r.s.getTime(), end: r.e.getTime() }));
    const slots = computeSlots({ date: opts.date, durationMinutes: duration, clinicWindows: clinic.rows, dentistWindows: avail.rows, isHoliday: false, blocked, now, rules });
    if (slots.length) result.push({ dentistId: d.id, slots });
  }
  return result;
}
