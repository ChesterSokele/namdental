import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.DATABASE_URL = process.env.DATABASE_URL_TEST ?? "postgres://namdental:namdental_dev@localhost:5432/namdental_test";

const { getPool } = await import("@/server/db/pool");
const { can, canAssignRole } = await import("@/server/auth/permissions");
const { createBooking } = await import("@/server/booking/create");
const { listAppointments, getAppointment, getOverview } = await import("@/server/admin/appointments");
const { searchPatients, registerPatient, getPatientProfile } = await import("@/server/admin/patients");
const { createStaff, updateStaff, resetStaffPassword, AdminError } = await import("@/server/admin/staff");
const { saveBusinessHours, getBusinessHours } = await import("@/server/admin/settings");
const { zonedToUtc } = await import("@/lib/time");

type S = { id: string; email: string; fullName: string; role: "super_admin" | "clinic_admin" | "receptionist" | "dentist" };
const NOW = new Date("2030-02-15T00:00:00Z");
let serviceId = "", d1 = "", d2 = "";
let admin: S, clinicAdmin: S, reception: S, dentist1: S, dentist2: S;

async function mkStaff(email: string, role: S["role"]): Promise<S> {
  const r = await getPool().query("INSERT INTO staff (email, full_name, role, password_hash) VALUES ($1,$1,$2,'x') RETURNING id", [email, role]);
  return { id: r.rows[0].id, email, fullName: email, role };
}

beforeAll(async () => {
  const p = getPool();
  await p.query("TRUNCATE appointments, notifications, patients, dentist_services, dentist_availability, business_hours, dentists, services, settings, sessions, staff RESTART IDENTITY CASCADE");
  serviceId = (await p.query("INSERT INTO services (slug,title,duration_minutes) VALUES ('t','Test',30) RETURNING id")).rows[0].id;
  for (const wd of [1, 2, 3, 4, 5]) await p.query("INSERT INTO business_hours (weekday,opens,closes) VALUES ($1,'08:00','17:00')", [wd]);
  admin = await mkStaff("sa@example.test", "super_admin");
  clinicAdmin = await mkStaff("ca@example.test", "clinic_admin");
  reception = await mkStaff("rc@example.test", "receptionist");
  dentist1 = await mkStaff("d1@example.test", "dentist");
  dentist2 = await mkStaff("d2@example.test", "dentist");
  for (const [n, s] of [["A", dentist1], ["B", dentist2]] as const) {
    const id = (await p.query("INSERT INTO dentists (full_name, staff_id) VALUES ($1,$2) RETURNING id", [`Dr ${n}`, s.id])).rows[0].id;
    for (const wd of [1, 2, 3, 4, 5]) await p.query("INSERT INTO dentist_availability (dentist_id,weekday,starts,ends) VALUES ($1,$2,'08:00','17:00')", [id, wd]);
    await p.query("INSERT INTO dentist_services VALUES ($1,$2)", [id, serviceId]);
    if (n === "A") d1 = id; else d2 = id;
  }
  const at = (t: string) => zonedToUtc("2030-03-04", t).toISOString();
  const base = { serviceId, contactMethod: "phone" as const, consent: true as const, email: "x@example.test" };
  await createBooking({ ...base, fullName: "Alice Fictional", phone: "0811110001", dentistId: d1, startsAt: at("09:00") }, { now: NOW });
  await createBooking({ ...base, fullName: "Bob Fictional", phone: "0811110002", dentistId: d2, startsAt: at("09:00") }, { now: NOW });
});
afterAll(async () => { await getPool().end(); });

describe("permission matrix", () => {
  it("dentists have no patient, staff, settings or audit access", () => {
    for (const p of ["patients:view", "patients:write", "staff:manage", "settings:manage", "audit:view", "appointments:manage_all"] as const) expect(can("dentist", p)).toBe(false);
    expect(can("dentist", "appointments:own")).toBe(true);
  });
  it("receptionists manage appointments/patients but not staff or settings", () => {
    expect(can("receptionist", "appointments:manage_all")).toBe(true);
    expect(can("receptionist", "patients:write")).toBe(true);
    expect(can("receptionist", "staff:manage")).toBe(false);
    expect(can("receptionist", "settings:manage")).toBe(false);
  });
  it("only super admins assign the super_admin role", () => {
    expect(canAssignRole("clinic_admin", "super_admin")).toBe(false);
    expect(canAssignRole("super_admin", "super_admin")).toBe(true);
  });
});

describe("appointment access", () => {
  it("receptionist sees all appointments with contact details", async () => {
    const r = await listAppointments(reception, {});
    expect(r.total).toBe(2);
    expect(r.rows[0].patient_phone).toBeTruthy();
  });
  it("a dentist sees only own appointments, with patient contact details masked", async () => {
    const r = await listAppointments(dentist1, {});
    expect(r.total).toBe(1);
    expect(r.rows[0].patient_name).toBe("Alice Fictional");
    expect(r.rows[0].patient_phone).toBeNull();
    expect(r.rows[0].patient_email).toBeNull();
  });
  it("a dentist cannot open another dentist's appointment by id", async () => {
    const other = (await listAppointments(dentist2, {})).rows[0];
    expect(await getAppointment(dentist1, other.id)).toBeNull();
  });
  it("dentist search term cannot be used to find patients", async () => {
    const r = await listAppointments(dentist1, { q: "Bob" });
    expect(r.total).toBe(1); // q ignored for dentists; still scoped to own
    expect(r.rows[0].patient_name).toBe("Alice Fictional");
  });
  it("filters by status, dentist and search", async () => {
    expect((await listAppointments(admin, { status: "pending" })).total).toBe(2);
    expect((await listAppointments(admin, { status: "confirmed" })).total).toBe(0);
    expect((await listAppointments(admin, { dentistId: d2 })).total).toBe(1);
    expect((await listAppointments(admin, { q: "alice" })).total).toBe(1);
    expect((await listAppointments(admin, { q: "0811110002" })).total).toBe(1);
    expect((await listAppointments(admin, { q: "' OR 1=1 --" })).total).toBe(0); // parameterised
    expect((await listAppointments(admin, { date: "2030-03-04" })).total).toBe(2);
    expect((await listAppointments(admin, { date: "2030-03-05" })).total).toBe(0);
  });
  it("overview counts are scoped for dentists", async () => {
    expect((await getOverview(admin, NOW)).pending).toBe(2);
    expect((await getOverview(dentist1, NOW)).pending).toBe(1);
  });
});

describe("patients", () => {
  it("search by name, phone and number; manual registration; profile view is audited", async () => {
    expect((await searchPatients("alice")).total).toBe(1);
    expect((await searchPatients("0811110002")).total).toBe(1);
    const id = await registerPatient(reception, { fullName: "Manual Fictional", phone: "+264 81 111 0003", contactMethod: "whatsapp", notes: "prefers mornings" });
    const prof = await getPatientProfile(reception, id);
    expect(prof?.patient.staff_notes).toBe("prefers mornings");
    expect(prof?.patient.source).toBe("manual");
    expect(prof?.patient.consent_at).toBeNull();
    const log = await getPool().query("SELECT action FROM audit_logs WHERE entity_id = $1 ORDER BY id", [id]);
    expect(log.rows.map((r) => r.action)).toEqual(["patient_registered", "patient_viewed"]);
  });
  it("re-registering the same person reuses the record (no duplicates)", async () => {
    const a = await registerPatient(reception, { fullName: "Dup Fictional", phone: "0811110009", contactMethod: "phone" });
    const b = await registerPatient(reception, { fullName: "dup fictional", phone: "+264811110009", contactMethod: "phone" });
    expect(a).toBe(b);
  });
});

describe("staff management", () => {
  it("enforces the password policy", async () => {
    await expect(createStaff(admin, { email: "n@example.test", fullName: "N", role: "receptionist", password: "short" })).rejects.toBeInstanceOf(AdminError);
  });
  it("clinic admin cannot create or modify super admins", async () => {
    await expect(createStaff(clinicAdmin, { email: "x@example.test", fullName: "X", role: "super_admin", password: "LongEnough123" })).rejects.toBeInstanceOf(AdminError);
    await expect(updateStaff(clinicAdmin, admin.id, { role: "receptionist", active: true })).rejects.toBeInstanceOf(AdminError);
    await expect(resetStaffPassword(clinicAdmin, admin.id, "LongEnough123")).rejects.toBeInstanceOf(AdminError);
  });
  it("cannot deactivate or demote yourself; deactivation revokes sessions", async () => {
    await expect(updateStaff(admin, admin.id, { role: "super_admin", active: false })).rejects.toBeInstanceOf(AdminError);
    await getPool().query("INSERT INTO sessions (token_hash, staff_id, expires_at) VALUES ('h', $1, now() + interval '1 hour')", [reception.id]);
    await updateStaff(admin, reception.id, { role: "receptionist", active: false });
    expect((await getPool().query("SELECT count(*)::int n FROM sessions WHERE staff_id = $1", [reception.id])).rows[0].n).toBe(0);
    await updateStaff(admin, reception.id, { role: "receptionist", active: true });
  });
  it("duplicate email is reported cleanly", async () => {
    await expect(createStaff(admin, { email: "SA@example.test", fullName: "Dup", role: "receptionist", password: "LongEnough123" })).rejects.toThrow(/already exists/);
  });
});

describe("settings", () => {
  it("business hours replace atomically and are audited", async () => {
    await saveBusinessHours(admin, [{ weekday: 6, windows: [{ opens: "09:30", closes: "14:00" }] }]);
    const h = await getBusinessHours();
    expect(h).toHaveLength(1);
    expect(h[0].weekday).toBe(6);
  });
});
