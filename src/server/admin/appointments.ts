import { query } from "../db/pool";
import { addDays, dateInTz, zonedToUtc } from "@/lib/time";
import type { CurrentStaff } from "../auth/session";
import { can } from "../auth/permissions";
import { normalizePhone } from "../security";

export type AppointmentRow = {
  id: string; reference: string; status: string; starts_at: Date; ends_at: Date;
  patient_id: string; patient_name: string; patient_phone: string | null; patient_email: string | null;
  dentist_id: string; dentist_name: string; service_title: string; patient_note: string | null;
  cancel_requested_at: Date | null; reschedule_requested_at: Date | null; reschedule_note: string | null; cancel_reason: string | null;
};

export type Filters = { q?: string; date?: string; dentistId?: string; serviceId?: string; status?: string; requests?: boolean; from?: Date; to?: Date; page?: number };

const PAGE = 25;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES = ["pending", "confirmed", "completed", "cancelled", "no_show"];

/** Dentists only see their own appointments and never patient email/phone (data minimisation). */
async function scope(staff: CurrentStaff) {
  if (can(staff.role, "appointments:manage_all")) return { dentistId: null as string | null, mask: false };
  const d = await query<{ id: string }>("SELECT id FROM dentists WHERE staff_id = $1", [staff.id]);
  return { dentistId: d.rows[0]?.id ?? "00000000-0000-0000-0000-000000000000", mask: true };
}

const SELECT = (mask: boolean) => `SELECT a.id, a.reference, a.status, a.starts_at, a.ends_at, a.patient_id, pt.full_name patient_name,
  ${mask ? "NULL::text" : "pt.phone"} patient_phone, ${mask ? "NULL::text" : "pt.email"} patient_email,
  a.dentist_id, d.full_name dentist_name, s.title service_title, ${mask ? "NULL::text" : "a.patient_note"} patient_note,
  a.cancel_requested_at, a.reschedule_requested_at, a.reschedule_note, a.cancel_reason`;
const FROM = "FROM appointments a JOIN patients pt ON pt.id = a.patient_id JOIN dentists d ON d.id = a.dentist_id JOIN services s ON s.id = a.service_id";

export async function listAppointments(staff: CurrentStaff, f: Filters): Promise<{ rows: AppointmentRow[]; total: number; pages: number }> {
  const sc = await scope(staff);
  const where: string[] = [];
  const p: unknown[] = [];
  const add = (sql: string, v: unknown) => { p.push(v); where.push(sql.split("?").join(`$${p.length}`)); };
  if (sc.dentistId) add("a.dentist_id = ?", sc.dentistId);
  if (f.dentistId && UUID.test(f.dentistId)) add("a.dentist_id = ?", f.dentistId);
  if (f.serviceId && UUID.test(f.serviceId)) add("a.service_id = ?", f.serviceId);
  if (f.status && STATUSES.includes(f.status)) add("a.status = ?::appointment_status", f.status);
  if (f.date && /^\d{4}-\d{2}-\d{2}$/.test(f.date)) {
    add("a.starts_at >= ?", zonedToUtc(f.date, "00:00"));
    add("a.starts_at < ?", zonedToUtc(addDays(f.date, 1), "00:00"));
  }
  if (f.from) add("a.starts_at >= ?", f.from);
  if (f.to) add("a.starts_at < ?", f.to);
  if (f.requests) where.push("(a.cancel_requested_at IS NOT NULL OR a.reschedule_requested_at IS NOT NULL) AND a.status IN ('pending','confirmed')");
  if (f.q && !sc.mask) {
    const like = `%${f.q.trim().replace(/[%_\\]/g, "\\$&")}%`;
    p.push(like);
    const likeIdx = p.length;
    const digits = normalizePhone(f.q);
    p.push(digits.length >= 5 ? `%${digits}%` : "%no-phone-match%");
    where.push(`(pt.full_name ILIKE $${likeIdx} OR pt.phone ILIKE $${likeIdx} OR pt.phone_normalized LIKE $${p.length} OR a.reference ILIKE $${likeIdx} OR pt.patient_number ILIKE $${likeIdx})`);
  }
  const w = where.length ? "WHERE " + where.join(" AND ") : "";
  const total = (await query<{ n: number }>(`SELECT count(*)::int n ${FROM} ${w}`, p)).rows[0].n;
  const page = Math.max(1, Math.floor(f.page ?? 1));
  const unpaged = !!(f.from && f.to);
  const rows = await query<AppointmentRow>(
    `${SELECT(sc.mask)} ${FROM} ${w} ORDER BY a.starts_at ${f.from ? "ASC" : "DESC"} ${unpaged ? "" : `LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`}`,
    p,
  );
  return { rows: rows.rows, total, pages: Math.max(1, Math.ceil(total / PAGE)) };
}

export async function getAppointment(staff: CurrentStaff, id: string): Promise<AppointmentRow | null> {
  if (!UUID.test(id)) return null;
  const sc = await scope(staff);
  const r = await query<AppointmentRow>(
    `${SELECT(sc.mask)} ${FROM} WHERE a.id = $1 ${sc.dentistId ? "AND a.dentist_id = $2" : ""}`,
    sc.dentistId ? [id, sc.dentistId] : [id],
  );
  return r.rows[0] ?? null;
}

export type Overview = {
  total: number; today: number; pending: number; confirmed: number; completed: number; cancelled: number; noShow: number; upcoming: number; requests: number;
  perDay: { date: string; n: number }[];
};

export async function getOverview(staff: CurrentStaff, now = new Date()): Promise<Overview> {
  const sc = await scope(staff);
  const today = dateInTz(now);
  const ds = zonedToUtc(today, "00:00");
  const de = zonedToUtc(addDays(today, 1), "00:00");
  const params: unknown[] = [ds, de, now];
  if (sc.dentistId) params.push(sc.dentistId);
  const r = await query<Record<string, number>>(
    `SELECT count(*)::int total,
      count(*) FILTER (WHERE starts_at >= $1 AND starts_at < $2 AND status IN ('pending','confirmed'))::int today,
      count(*) FILTER (WHERE status='pending')::int pending, count(*) FILTER (WHERE status='confirmed')::int confirmed,
      count(*) FILTER (WHERE status='completed')::int completed, count(*) FILTER (WHERE status='cancelled')::int cancelled,
      count(*) FILTER (WHERE status='no_show')::int "noShow",
      count(*) FILTER (WHERE starts_at >= $3 AND status IN ('pending','confirmed'))::int upcoming,
      count(*) FILTER (WHERE (cancel_requested_at IS NOT NULL OR reschedule_requested_at IS NOT NULL) AND status IN ('pending','confirmed'))::int requests
     FROM appointments WHERE true ${sc.dentistId ? "AND dentist_id = $4" : ""}`,
    params,
  );
  const end = zonedToUtc(addDays(today, 14), "00:00");
  const p2: unknown[] = [ds, end];
  if (sc.dentistId) p2.push(sc.dentistId);
  const days = await query<{ starts_at: Date }>(
    `SELECT starts_at FROM appointments WHERE starts_at >= $1 AND starts_at < $2 AND status IN ('pending','confirmed') ${sc.dentistId ? "AND dentist_id = $3" : ""}`,
    p2,
  );
  const counts = new Map<string, number>();
  for (const d of days.rows) {
    const k = dateInTz(d.starts_at);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const perDay = Array.from({ length: 14 }, (_, i) => {
    const date = addDays(today, i);
    return { date, n: counts.get(date) ?? 0 };
  });
  return { ...(r.rows[0] as unknown as Overview), perDay };
}
