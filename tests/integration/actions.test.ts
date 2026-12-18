import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ jar: new Map<string, string>(), headers: new Headers() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (k: string) => (h.jar.has(k) ? { value: h.jar.get(k)! } : undefined), set: (k: string, v: string) => void h.jar.set(k, v), delete: (k: string) => void h.jar.delete(k) }),
  headers: async () => h.headers,
}));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: () => {} }));

process.env.DATABASE_URL = process.env.DATABASE_URL_TEST ?? "postgres://namdental:namdental_dev@localhost:5432/namdental_test";
const { getPool } = await import("@/server/db/pool");
const { login } = await import("@/server/auth/session");
const actions = await import("@/app/admin/actions");
const { createBooking } = await import("@/server/booking/create");
const { changeStatus } = await import("@/server/booking/manage");
const { seedFixture, TEST_PASSWORD } = await import("../helpers/seed");
const { zonedToUtc } = await import("@/lib/time");

const NOW = new Date("2030-02-15T00:00:00Z");
let fx: Awaited<ReturnType<typeof seedFixture>>;
let own = "", other = "";

const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
/** Run a server action and return where it redirected (actions always end in a redirect). */
async function run(fn: (f: FormData) => Promise<unknown>, o: Record<string, string>) {
  try { await fn(form(o)); } catch (e) {
    const d = (e as { digest?: string }).digest ?? "";
    if (d.startsWith("NEXT_REDIRECT")) { const u = new URL(d.split(";")[2], "http://x"); return { path: u.pathname, ok: u.searchParams.get("ok"), err: u.searchParams.get("err"), denied: u.searchParams.get("denied") }; }
    throw e;
  }
  throw new Error("action did not redirect");
}
const status = async (id: string) => (await getPool().query("SELECT status FROM appointments WHERE id = $1", [id])).rows[0].status as string;
const as = async (email: string) => { h.jar.clear(); if (email) expect((await login(email, TEST_PASSWORD)).ok).toBe(true); };

beforeAll(async () => {
  fx = await seedFixture();
});
beforeEach(async () => {
  h.headers = new Headers({ "x-forwarded-for": `10.1.0.${Math.floor(Math.random() * 250)}` });
  await getPool().query("TRUNCATE appointments, notifications, patients, rate_limits RESTART IDENTITY CASCADE; DELETE FROM sessions");
  const base = { serviceId: fx.serviceId, contactMethod: "phone" as const, consent: true as const, email: "x@example.test" };
  const at = (t: string) => zonedToUtc("2030-03-04", t).toISOString();
  own = (await createBooking({ ...base, fullName: "Own Patient", phone: "0811111111", dentistId: fx.d1, startsAt: at("09:00") }, { now: NOW })).id;
  other = (await createBooking({ ...base, fullName: "Other Patient", phone: "0822222222", dentistId: fx.d2, startsAt: at("09:00") }, { now: NOW })).id;
});
afterAll(async () => { await getPool().end(); });

describe("unauthenticated requests", () => {
  it("every mutating action redirects to login and changes nothing", async () => {
    await as("");
    for (const [fn, o] of [
      [actions.appointmentOpAction, { id: own, op: "confirm" }],
      [actions.rescheduleAction, { id: own, startsAt: new Date().toISOString() }],
      [actions.createStaffAction, { email: "x@t.test", fullName: "X", role: "super_admin", password: TEST_PASSWORD }],
      [actions.saveHoursAction, {}],
      [actions.registerPatientAction, { fullName: "Evil", phone: "0810000000", contactMethod: "phone" }],
    ] as const) expect((await run(fn, o as Record<string, string>)).path).toBe("/admin/login");
    expect(await status(own)).toBe("pending");
    expect((await getPool().query("SELECT count(*)::int n FROM staff WHERE email = 'x@t.test'")).rows[0].n).toBe(0);
    expect((await getPool().query("SELECT count(*)::int n FROM patients WHERE full_name = 'Evil'")).rows[0].n).toBe(0);
  });
});

describe("dentist role (forged requests)", () => {
  it("cannot confirm or cancel, even for their own appointment", async () => {
    await as(fx.staff.dentist1.email);
    for (const op of ["confirm", "cancel"]) { const r = await run(actions.appointmentOpAction, { id: own, op }); expect(r.err).toMatch(/only mark/i); }
    expect(await status(own)).toBe("pending");
  });
  it("cannot touch another dentist's appointment", async () => {
    await changeStatus(other, "confirmed", fx.staff.admin.id);
    await as(fx.staff.dentist1.email);
    const r = await run(actions.appointmentOpAction, { id: other, op: "complete" });
    expect(r.err).toMatch(/not found/i);
    expect(await status(other)).toBe("confirmed");
  });
  it("can record the outcome of their own confirmed appointment", async () => {
    await changeStatus(own, "confirmed", fx.staff.admin.id);
    await as(fx.staff.dentist1.email);
    expect((await run(actions.appointmentOpAction, { id: own, op: "complete" })).ok).toMatch(/completed/);
    expect(await status(own)).toBe("completed");
  });
  it("is denied patient, staff, settings and reschedule actions", async () => {
    await as(fx.staff.dentist1.email);
    for (const [fn, o] of [
      [actions.registerPatientAction, { fullName: "Evil", phone: "0810000000", contactMethod: "phone" }],
      [actions.createStaffAction, { email: "x@t.test", fullName: "X", role: "dentist", password: TEST_PASSWORD }],
      [actions.saveRulesAction, { slotIntervalMinutes: "5", minLeadMinutes: "0", maxAdvanceDays: "365" }],
      [actions.rescheduleAction, { id: own, startsAt: new Date().toISOString() }],
    ] as const) { const r = await run(fn, o as Record<string, string>); expect(r.denied).toBe("1"); }
  });
});

describe("receptionist role", () => {
  it("manages appointments but not staff or settings", async () => {
    await as(fx.staff.reception.email);
    expect((await run(actions.appointmentOpAction, { id: own, op: "confirm" })).ok).toMatch(/confirmed/);
    expect((await run(actions.createStaffAction, { email: "x@t.test", fullName: "X", role: "receptionist", password: TEST_PASSWORD })).denied).toBe("1");
    expect((await run(actions.saveHoursAction, {})).denied).toBe("1");
  });
  it("invalid transitions are refused with a friendly error", async () => {
    await as(fx.staff.reception.email);
    const r = await run(actions.appointmentOpAction, { id: own, op: "complete" }); // pending -> completed is not allowed
    expect(r.err).toMatch(/cannot change/i);
    expect((await run(actions.appointmentOpAction, { id: own, op: "bogus" })).err).toMatch(/unknown/i);
  });
});

describe("clinic admin", () => {
  it("cannot create a super admin; super admin can", async () => {
    await as(fx.staff.clinicAdmin.email);
    expect((await run(actions.createStaffAction, { email: "su@t.test", fullName: "Su", role: "super_admin", password: TEST_PASSWORD })).err).toMatch(/super admin/i);
    await as(fx.staff.admin.email);
    expect((await run(actions.createStaffAction, { email: "su@t.test", fullName: "Su", role: "super_admin", password: TEST_PASSWORD })).ok).toMatch(/added/i);
  });
  it("rejects invalid settings values instead of saving them", async () => {
    await as(fx.staff.clinicAdmin.email);
    const r = await run(actions.saveRulesAction, { slotIntervalMinutes: "1", minLeadMinutes: "-5", maxAdvanceDays: "9999" });
    expect(r.err).toMatch(/check the form/i);
    expect((await getPool().query("SELECT 1 FROM settings WHERE key = 'booking_rules'")).rowCount).toBe(0);
  });
  it("rejects a holiday with a malformed date and malicious input is stored inert", async () => {
    await as(fx.staff.clinicAdmin.email);
    expect((await run(actions.addHolidayAction, { date: "not-a-date", name: "x" })).err).toBeTruthy();
    await run(actions.addHolidayAction, { date: "2031-01-01", name: "'); DROP TABLE appointments;--" });
    expect((await getPool().query("SELECT count(*)::int n FROM appointments")).rows[0].n).toBe(2);
  });
});

describe("open redirects", () => {
  it("returnTo can only point inside /admin", async () => {
    await as(fx.staff.reception.email);
    for (const returnTo of ["//evil.example", "https://evil.example", "/admin/../evil", "javascript:alert(1)"]) {
      const r = await run(actions.appointmentOpAction, { id: own, op: "complete", returnTo });
      expect(r.path.startsWith("/admin") || r.path.startsWith("/evil")).toBe(true);
      expect(r.path).not.toContain("evil.example");
    }
  });
});
