import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Pool } from "pg";

process.env.DATABASE_URL = process.env.DATABASE_URL_TEST ?? "postgres://namdental:namdental_dev@localhost:5432/namdental_test";

const { createBooking, SlotUnavailableError } = await import("@/server/booking/create");
const { changeStatus, reschedule, requestCancel, lookupForPatient, InvalidTransitionError } = await import("@/server/booking/manage");
const { getPool } = await import("@/server/db/pool");
const { rateLimit } = await import("@/server/security");
const { zonedToUtc } = await import("@/lib/time");

const NOW = new Date("2030-02-15T00:00:00Z");
const DATE = "2030-03-04"; // Monday
let serviceId = "", dentistId = "", dentist2 = "", staffId = "";
const person = (n: number) => ({ fullName: `Test Person ${n}`, phone: `+26481000000${n}`, email: `p${n}@example.test`, contactMethod: "email" as const, consent: true as const });
const at = (t: string) => zonedToUtc(DATE, t).toISOString();

beforeAll(async () => {
  const p = getPool();
  await p.query("TRUNCATE appointments, notifications, patients, dentist_services, dentist_availability, business_hours, dentists, services, holidays, time_off, settings, rate_limits, sessions, staff RESTART IDENTITY CASCADE");
  serviceId = (await p.query("INSERT INTO services (slug,title,duration_minutes) VALUES ('t','Test',30) RETURNING id")).rows[0].id;
  staffId = (await p.query("INSERT INTO staff (email,full_name,role,password_hash) VALUES ('s@example.test','S','receptionist','x') RETURNING id")).rows[0].id;
  for (const wd of [1, 2, 3, 4, 5]) await p.query("INSERT INTO business_hours (weekday,opens,closes) VALUES ($1,'08:00','17:00')", [wd]);
  for (const n of ["A", "B"]) {
    const id = (await p.query("INSERT INTO dentists (full_name) VALUES ($1) RETURNING id", [`Dr ${n}`])).rows[0].id;
    for (const wd of [1, 2, 3, 4, 5]) await p.query("INSERT INTO dentist_availability (dentist_id,weekday,starts,ends) VALUES ($1,$2,'08:00','17:00')", [id, wd]);
    await p.query("INSERT INTO dentist_services VALUES ($1,$2)", [id, serviceId]);
    if (n === "A") dentistId = id; else dentist2 = id;
  }
});
beforeEach(async () => { await getPool().query("TRUNCATE appointments, notifications RESTART IDENTITY CASCADE"); });
afterAll(async () => { await getPool().end(); });

const book = (n: number, time: string, d = dentistId) => createBooking({ ...person(n), serviceId, dentistId: d, startsAt: at(time) }, { now: NOW });

describe("booking", () => {
  it("creates a pending booking with reference and queues notifications", async () => {
    const b = await book(1, "09:00");
    expect(b.reference).toMatch(/^ND-[A-Z2-9]{8}$/);
    const rows = await getPool().query("SELECT status FROM appointments");
    expect(rows.rows[0].status).toBe("pending");
    const n = await getPool().query("SELECT status FROM notifications");
    expect(n.rows.every((r) => r.status === "queued")).toBe(true); // never 'sent' without a provider
  });

  it("rejects a second booking of the same slot for the same dentist", async () => {
    await book(1, "09:00");
    await expect(book(2, "09:00")).rejects.toBeInstanceOf(SlotUnavailableError);
  });

  it("rejects overlapping slots of different start (duration conflict)", async () => {
    await getPool().query("UPDATE services SET duration_minutes = 60");
    await book(1, "09:00");
    await expect(book(2, "09:30")).rejects.toBeInstanceOf(SlotUnavailableError);
    await getPool().query("UPDATE services SET duration_minutes = 30");
  });

  it("concurrent bookings for one slot: exactly one wins (DB constraint)", async () => {
    const results = await Promise.allSettled(Array.from({ length: 8 }, (_, i) => book(i + 1, "10:00")));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await getPool().query("SELECT count(*)::int c FROM appointments")).rows[0].c).toBe(1);
  });

  it("the raw constraint blocks overlaps even if app logic is bypassed", async () => {
    const p = getPool();
    const pid = (await p.query("INSERT INTO patients (full_name,phone,phone_normalized) VALUES ('x','1','1') RETURNING id")).rows[0].id;
    const ins = (ref: string) => p.query("INSERT INTO appointments (reference,patient_id,dentist_id,service_id,starts_at,ends_at,token_hash) VALUES ($1,$2,$3,$4,'2030-03-04T07:00Z','2030-03-04T07:30Z','h')", [ref, pid, dentistId, serviceId]);
    await ins("R1");
    await expect(ins("R2")).rejects.toMatchObject({ code: "23P01" });
  });

  it("'any dentist' falls through to the second dentist when the first is taken", async () => {
    await book(1, "11:00", dentistId);
    const b = await book(2, "11:00", "any" as string);
    expect(b.dentistId).toBe(dentist2);
  });

  it("cancelled appointments free the slot", async () => {
    const b = await book(1, "12:00");
    await changeStatus(b.id, "cancelled", staffId);
    await expect(book(2, "12:00")).resolves.toBeTruthy();
  });

  it("rejects times outside hours, on holidays and in the past", async () => {
    await expect(book(1, "06:00")).rejects.toBeInstanceOf(SlotUnavailableError);
    await expect(book(1, "16:45")).rejects.toBeInstanceOf(SlotUnavailableError);
    await getPool().query("INSERT INTO holidays VALUES ($1,'Test holiday')", [DATE]);
    await expect(book(1, "09:00")).rejects.toBeInstanceOf(SlotUnavailableError);
    await getPool().query("DELETE FROM holidays");
    await expect(createBooking({ ...person(1), serviceId, dentistId, startsAt: at("09:00") }, { now: new Date("2030-03-05T00:00:00Z") })).rejects.toBeInstanceOf(SlotUnavailableError);
  });

  it("status workflow enforces valid transitions and writes the audit log", async () => {
    const b = await book(1, "13:00");
    await expect(changeStatus(b.id, "completed", staffId)).rejects.toBeInstanceOf(InvalidTransitionError);
    await changeStatus(b.id, "confirmed", staffId);
    await changeStatus(b.id, "no_show", staffId);
    await expect(changeStatus(b.id, "confirmed", staffId)).rejects.toBeInstanceOf(InvalidTransitionError);
    const log = await getPool().query("SELECT action FROM audit_logs WHERE entity_id = $1 ORDER BY id", [b.id]);
    expect(log.rows.map((r) => r.action)).toEqual(["appointment_created", "status_confirmed", "status_no_show"]);
  });

  it("reschedule moves the slot, and refuses a taken one", async () => {
    const a = await book(1, "09:00"); const b = await book(2, "09:30");
    await expect(reschedule(a.id, new Date(at("09:30")), staffId, NOW)).rejects.toBeInstanceOf(SlotUnavailableError);
    await reschedule(a.id, new Date(at("14:00")), staffId, NOW);
    expect((await getPool().query("SELECT starts_at FROM appointments WHERE id=$1", [a.id])).rows[0].starts_at.toISOString()).toBe(at("14:00"));
    await expect(book(3, "09:00")).resolves.toBeTruthy(); // old slot is free again
    void b;
  });

  it("patient token: cancel request works only with the right token", async () => {
    const b = await book(1, "15:00");
    expect(await requestCancel(b.reference, "wrong-token")).toBe(false);
    expect(await lookupForPatient(b.reference, "wrong-token")).toBeNull();
    expect(await requestCancel(b.reference, b.token, "plans changed")).toBe(true);
    expect((await lookupForPatient(b.reference, b.token))?.cancel_requested_at).toBeTruthy();
  });
});

describe("privacy & integrity", () => {
  it("anon and authenticated roles cannot read patient data (RLS/grants)", async () => {
    await book(1, "09:00");
    const c = await getPool().connect();
    try {
      for (const role of ["anon", "authenticated"]) {
        await c.query(`SET ROLE ${role}`);
        await expect(c.query("SELECT * FROM patients")).rejects.toMatchObject({ code: "42501" });
        await expect(c.query("SELECT * FROM appointments")).rejects.toMatchObject({ code: "42501" });
        await c.query("RESET ROLE");
      }
    } finally { c.release(); }
  });

  it("audit log is append-only", async () => {
    await book(1, "09:00");
    await expect(getPool().query("DELETE FROM audit_logs")).rejects.toThrow(/append-only/);
    await expect(getPool().query("UPDATE audit_logs SET action='x'")).rejects.toThrow(/append-only/);
  });

  it("rate limiter blocks after the limit", async () => {
    const key = "test-" + Math.random();
    const r = [];
    for (let i = 0; i < 4; i++) r.push(await rateLimit(key, 3, 60));
    expect(r).toEqual([true, true, true, false]);
  });
});
void Pool;
