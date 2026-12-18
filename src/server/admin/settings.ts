import { z } from "zod";
import { audit } from "../audit";
import type { CurrentStaff } from "../auth/session";
import { query, withTransaction } from "../db/pool";
import { defaultRules, type BookingRules } from "../booking/slots";

export const rulesSchema = z.object({
  slotIntervalMinutes: z.coerce.number().int().min(5).max(120),
  minLeadMinutes: z.coerce.number().int().min(0).max(14 * 24 * 60),
  maxAdvanceDays: z.coerce.number().int().min(1).max(365),
});

export type NotificationPrefs = { patientRequestEmail: boolean; patientConfirmationEmail: boolean; patientCancelEmail: boolean; clinicNewBookingEmail: boolean; clinicEmail: string };
export const defaultNotificationPrefs: NotificationPrefs = { patientRequestEmail: true, patientConfirmationEmail: true, patientCancelEmail: true, clinicNewBookingEmail: true, clinicEmail: "" };

async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const r = await query<{ value: Partial<T> }>("SELECT value FROM settings WHERE key = $1", [key]);
  return { ...fallback, ...(r.rows[0]?.value ?? {}) };
}
async function putSetting(staff: CurrentStaff, key: string, value: unknown) {
  await query("INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()", [key, JSON.stringify(value)]);
  await audit({ actorStaffId: staff.id, actor: "staff", action: "settings_updated", entity: "settings", entityId: key });
}

export const getRulesSetting = () => getSetting<BookingRules>("booking_rules", defaultRules);
export const saveRules = (s: CurrentStaff, v: BookingRules) => putSetting(s, "booking_rules", v);
export const getNotificationPrefs = () => getSetting<NotificationPrefs>("notifications", defaultNotificationPrefs);
export const saveNotificationPrefs = (s: CurrentStaff, v: NotificationPrefs) => putSetting(s, "notifications", v);

export async function getBusinessHours() {
  return (await query<{ weekday: number; opens: string; closes: string }>("SELECT weekday, opens, closes FROM business_hours ORDER BY weekday, opens")).rows;
}

export type DayHours = { weekday: number; windows: { opens: string; closes: string }[] };

/** Replace the whole weekly schedule atomically. */
export async function saveBusinessHours(staff: CurrentStaff, days: DayHours[]) {
  await withTransaction(async (c) => {
    await c.query("DELETE FROM business_hours");
    for (const d of days) for (const w of d.windows) await c.query("INSERT INTO business_hours (weekday, opens, closes) VALUES ($1,$2,$3)", [d.weekday, w.opens, w.closes]);
    await audit({ actorStaffId: staff.id, actor: "staff", action: "business_hours_updated", entity: "settings" }, c);
  });
}

export async function saveDentistAvailability(staff: CurrentStaff, dentistId: string, days: DayHours[]) {
  await withTransaction(async (c) => {
    await c.query("DELETE FROM dentist_availability WHERE dentist_id = $1", [dentistId]);
    for (const d of days) for (const w of d.windows) await c.query("INSERT INTO dentist_availability (dentist_id, weekday, starts, ends) VALUES ($1,$2,$3,$4)", [dentistId, d.weekday, w.opens, w.closes]);
    await audit({ actorStaffId: staff.id, actor: "staff", action: "dentist_availability_updated", entity: "dentist", entityId: dentistId }, c);
  });
}

export const listHolidays = async () => (await query<{ holiday_date: string; name: string }>("SELECT to_char(holiday_date,'YYYY-MM-DD') holiday_date, name FROM holidays ORDER BY holiday_date")).rows;
export const listTimeOff = async () =>
  (await query<{ id: string; dentist_id: string | null; dentist_name: string | null; starts_at: Date; ends_at: Date; reason: string | null }>(
    "SELECT t.id, t.dentist_id, d.full_name dentist_name, t.starts_at, t.ends_at, t.reason FROM time_off t LEFT JOIN dentists d ON d.id = t.dentist_id WHERE t.ends_at > now() ORDER BY t.starts_at",
  )).rows;

export const listAllServices = async () =>
  (await query<{ id: string; slug: string; title: string; summary: string; duration_minutes: number; active: boolean; sort_order: number }>(
    "SELECT id, slug, title, summary, duration_minutes, active, sort_order FROM services ORDER BY sort_order, title",
  )).rows;
