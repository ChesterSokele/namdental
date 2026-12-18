import { z } from "zod";
import { audit } from "../audit";
import { canAssignRole, ROLES } from "../auth/permissions";
import { hashPassword, passwordPolicyError } from "../auth/password";
import type { CurrentStaff, Role } from "../auth/session";
import { query, withTransaction } from "../db/pool";

export class AdminError extends Error {}

export const staffSchema = z.object({
  email: z.email().max(200),
  fullName: z.string().trim().min(2).max(100),
  role: z.enum(ROLES as [Role, ...Role[]]),
  password: z.string(),
});

export async function listStaff() {
  const r = await query<{ id: string; email: string; full_name: string; role: Role; active: boolean; locked: boolean }>(
    "SELECT id, email, full_name, role, active, (locked_until > now()) AS locked FROM staff ORDER BY full_name",
  );
  return r.rows;
}

export async function createStaff(actor: CurrentStaff, input: z.infer<typeof staffSchema>) {
  if (!canAssignRole(actor.role, input.role)) throw new AdminError("Only a super admin can create super admins.");
  const err = passwordPolicyError(input.password);
  if (err) throw new AdminError(err);
  try {
    const r = await query<{ id: string }>(
      "INSERT INTO staff (email, full_name, role, password_hash) VALUES ($1,$2,$3,$4) RETURNING id",
      [input.email, input.fullName, input.role, await hashPassword(input.password)],
    );
    await audit({ actorStaffId: actor.id, actor: "staff", action: "staff_created", entity: "staff", entityId: r.rows[0].id, metadata: { role: input.role } });
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new AdminError("A staff member with that email already exists.");
    throw e;
  }
}

export async function updateStaff(actor: CurrentStaff, id: string, patch: { role: Role; active: boolean }) {
  const cur = (await query<{ role: Role }>("SELECT role FROM staff WHERE id = $1", [id])).rows[0];
  if (!cur) throw new AdminError("Staff member not found.");
  // Non-super-admins can neither grant nor modify super admins.
  if (!canAssignRole(actor.role, patch.role) || !canAssignRole(actor.role, cur.role)) throw new AdminError("Only a super admin can change super admins.");
  if (id === actor.id && (!patch.active || patch.role !== actor.role)) throw new AdminError("You cannot change your own role or deactivate yourself.");
  await withTransaction(async (c) => {
    await c.query("UPDATE staff SET role = $2, active = $3, updated_at = now() WHERE id = $1", [id, patch.role, patch.active]);
    if (!patch.active) await c.query("DELETE FROM sessions WHERE staff_id = $1", [id]);
    await audit({ actorStaffId: actor.id, actor: "staff", action: "staff_updated", entity: "staff", entityId: id, metadata: { role: patch.role, active: patch.active } }, c);
  });
}

export async function resetStaffPassword(actor: CurrentStaff, id: string, password: string) {
  const target = (await query<{ role: Role }>("SELECT role FROM staff WHERE id = $1", [id])).rows[0];
  if (!target) throw new AdminError("Staff member not found.");
  if (!canAssignRole(actor.role, target.role)) throw new AdminError("Only a super admin can reset a super admin's password.");
  const err = passwordPolicyError(password);
  if (err) throw new AdminError(err);
  await withTransaction(async (c) => {
    await c.query("UPDATE staff SET password_hash = $2, failed_attempts = 0, locked_until = NULL, updated_at = now() WHERE id = $1", [id, await hashPassword(password)]);
    await c.query("DELETE FROM sessions WHERE staff_id = $1", [id]); // force re-login everywhere
    await audit({ actorStaffId: actor.id, actor: "staff", action: "staff_password_reset", entity: "staff", entityId: id }, c);
  });
}

export async function listDentists() {
  const r = await query<{ id: string; staff_id: string | null; full_name: string; title: string; qualifications: string | null; bio: string | null; practice_areas: string[]; bookable: boolean; service_ids: string[] }>(
    `SELECT d.id, d.staff_id, d.full_name, d.title, d.qualifications, d.bio, d.practice_areas, d.bookable,
       COALESCE((SELECT array_agg(service_id) FROM dentist_services ds WHERE ds.dentist_id = d.id), '{}') service_ids
     FROM dentists d ORDER BY d.full_name`,
  );
  return r.rows;
}

export async function getAvailability(dentistId: string) {
  const r = await query<{ weekday: number; starts: string; ends: string }>("SELECT weekday, starts, ends FROM dentist_availability WHERE dentist_id = $1 ORDER BY weekday, starts", [dentistId]);
  return r.rows;
}
