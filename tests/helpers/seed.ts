// Shared fixture for integration tests: one service, two dentists (each linked to a staff login), clinic hours Mon-Fri.
import { hashPassword } from "@/server/auth/password";
import { getPool } from "@/server/db/pool";

export const TEST_PASSWORD = "Correct-Horse-Battery-9";
export type Fixture = { serviceId: string; d1: string; d2: string; staff: Record<"admin" | "clinicAdmin" | "reception" | "dentist1" | "dentist2", { id: string; email: string }> };

export async function seedFixture(): Promise<Fixture> {
  const p = getPool();
  await p.query("TRUNCATE appointments, notifications, patients, dentist_services, dentist_availability, business_hours, dentists, services, holidays, time_off, settings, rate_limits, sessions, staff, audit_logs_dummy RESTART IDENTITY CASCADE".replace(", audit_logs_dummy", ""));
  const hash = await hashPassword(TEST_PASSWORD);
  const mk = async (email: string, role: string) => ({ id: (await p.query("INSERT INTO staff (email, full_name, role, password_hash) VALUES ($1,$1,$2,$3) RETURNING id", [email, role, hash])).rows[0].id as string, email });
  const staff = {
    admin: await mk("admin@t.test", "super_admin"), clinicAdmin: await mk("ca@t.test", "clinic_admin"), reception: await mk("rc@t.test", "receptionist"),
    dentist1: await mk("d1@t.test", "dentist"), dentist2: await mk("d2@t.test", "dentist"),
  };
  const serviceId = (await p.query("INSERT INTO services (slug,title,duration_minutes) VALUES ('t','Test Service',30) RETURNING id")).rows[0].id as string;
  for (const wd of [1, 2, 3, 4, 5]) await p.query("INSERT INTO business_hours (weekday,opens,closes) VALUES ($1,'08:00','17:00')", [wd]);
  const dent = async (name: string, staffId: string) => {
    const id = (await p.query("INSERT INTO dentists (full_name, staff_id) VALUES ($1,$2) RETURNING id", [name, staffId])).rows[0].id as string;
    for (const wd of [1, 2, 3, 4, 5]) await p.query("INSERT INTO dentist_availability (dentist_id,weekday,starts,ends) VALUES ($1,$2,'08:00','17:00')", [id, wd]);
    await p.query("INSERT INTO dentist_services VALUES ($1,$2)", [id, serviceId]);
    return id;
  };
  return { serviceId, d1: await dent("Dr One", staff.dentist1.id), d2: await dent("Dr Two", staff.dentist2.id), staff };
}
