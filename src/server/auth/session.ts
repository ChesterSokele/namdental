import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { audit } from "../audit";
import { query } from "../db/pool";
import { clientIp, newToken, rateLimit, sha256 } from "../security";
import { verifyPassword } from "./password";

export type Role = "super_admin" | "clinic_admin" | "receptionist" | "dentist";
export type CurrentStaff = { id: string; email: string; fullName: string; role: Role };

const COOKIE = "nd_session";
const SESSION_HOURS = 8;
const DUMMY_HASH = "scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA==$" + "A".repeat(86) + "==";

export async function login(email: string, password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const ip = clientIp(await headers());
  if (!(await rateLimit(`login:${ip}`, 10, 900))) return { ok: false, error: "Too many attempts. Try again later." };

  const r = await query<{ id: string; password_hash: string; active: boolean; locked_until: Date | null; failed_attempts: number }>(
    "SELECT id, password_hash, active, locked_until, failed_attempts FROM staff WHERE lower(email) = lower($1)", [email]);
  const s = r.rows[0];
  const generic = { ok: false as const, error: "Invalid email or password." };

  if (!s) { await verifyPassword(password, DUMMY_HASH).catch(() => false); return generic; } // equalise timing
  if (!s.active || (s.locked_until && s.locked_until > new Date())) return generic;

  if (!(await verifyPassword(password, s.password_hash))) {
    await query("UPDATE staff SET failed_attempts = failed_attempts + 1, locked_until = CASE WHEN failed_attempts + 1 >= 5 THEN now() + interval '15 minutes' ELSE locked_until END WHERE id = $1", [s.id]);
    await audit({ actor: "system", action: "login_failed", entity: "staff", entityId: s.id });
    return generic;
  }
  await query("UPDATE staff SET failed_attempts = 0, locked_until = NULL WHERE id = $1", [s.id]);
  const token = newToken();
  await query("INSERT INTO sessions (token_hash, staff_id, expires_at) VALUES ($1, $2, now() + $3 * interval '1 hour')", [sha256(token), s.id, SESSION_HOURS]);
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_HOURS * 3600 });
  await audit({ actorStaffId: s.id, actor: "staff", action: "login", entity: "staff", entityId: s.id });
  return { ok: true };
}

export async function logout() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await query("DELETE FROM sessions WHERE token_hash = $1", [sha256(t)]);
  jar.delete(COOKIE);
}

export async function getCurrentStaff(): Promise<CurrentStaff | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const r = await query<{ id: string; email: string; full_name: string; role: Role }>(
    `SELECT st.id, st.email, st.full_name, st.role FROM sessions se JOIN staff st ON st.id = se.staff_id
     WHERE se.token_hash = $1 AND se.expires_at > now() AND st.active`, [sha256(t)]);
  const s = r.rows[0];
  return s ? { id: s.id, email: s.email, fullName: s.full_name, role: s.role } : null;
}

/** Server-side guard for every admin page, action and route. */
export async function requireRole(...roles: Role[]): Promise<CurrentStaff> {
  const s = await getCurrentStaff();
  if (!s) redirect("/admin/login");
  if (roles.length && !roles.includes(s.role)) redirect("/admin?denied=1");
  return s;
}

import { can, type Permission } from "./permissions";

/** Guard by permission rather than role name. */
export async function requirePermission(p: Permission): Promise<CurrentStaff> {
  const s = await getCurrentStaff();
  if (!s) redirect("/admin/login");
  if (!can(s.role, p)) redirect("/admin?denied=1");
  return s;
}

/** Any role that may see appointments (all of them, or only their own). */
export async function requireAppointmentAccess(): Promise<CurrentStaff> {
  const s = await getCurrentStaff();
  if (!s) redirect("/admin/login");
  if (!can(s.role, "appointments:manage_all") && !can(s.role, "appointments:own")) redirect("/admin?denied=1");
  return s;
}
