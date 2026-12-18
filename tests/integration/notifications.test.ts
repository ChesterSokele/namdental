import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

process.env.DATABASE_URL = process.env.DATABASE_URL_TEST ?? "postgres://namdental:namdental_dev@localhost:5432/namdental_test";
delete process.env.CRON_SECRET;
delete process.env.CLINIC_NOTIFY_EMAIL;

const { getPool } = await import("@/server/db/pool");
const { createBooking } = await import("@/server/booking/create");
const { changeStatus, reschedule, requestCancel, lookupForPatient } = await import("@/server/booking/manage");
const { processQueue, MAX_ATTEMPTS } = await import("@/server/notifications/dispatch");
const { ResendEmailChannel } = await import("@/server/notifications/channels");
const { render } = await import("@/server/notifications/templates");
const { zonedToUtc } = await import("@/lib/time");
type Channel = import("@/server/notifications/channels").NotificationChannel;
type Msg = import("@/server/notifications/channels").OutboundMessage;
type Res = import("@/server/notifications/channels").SendResult;

const NOW = new Date("2030-02-15T00:00:00Z");
let serviceId = "", dentistId = "", staffId = "";
const at = (t: string) => zonedToUtc("2030-03-04", t).toISOString();

class FakeEmail implements Channel {
  readonly name = "email" as const;
  sent: Msg[] = [];
  configured = true;
  next: Res | null = null;
  isConfigured() { return this.configured; }
  async send(m: Msg): Promise<Res> {
    if (this.next) return this.next;
    this.sent.push(m);
    return { ok: true, providerId: `msg_${this.sent.length}` };
  }
}
const whatsapp = { name: "whatsapp" as const, isConfigured: () => false, send: async (): Promise<Res> => ({ ok: false, error: "n/a", retryable: false }) };
let email: FakeEmail;
const run = (extra: { env?: { CLINIC_NOTIFY_EMAIL?: string } } = {}) => processQueue({ channels: { email, whatsapp }, ...extra });

const book = (n: number, time = "09:00", extra: Partial<{ fullName: string; email: string }> = {}) =>
  createBooking({ serviceId, dentistId, startsAt: at(time), fullName: extra.fullName ?? `Test Person ${n}`, phone: `+2648100000${n}`, email: extra.email ?? `p${n}@example.test`, contactMethod: "email", consent: true }, { now: NOW });

beforeAll(async () => {
  const p = getPool();
  await p.query("TRUNCATE appointments, notifications, patients, dentist_services, dentist_availability, business_hours, dentists, services, settings, staff RESTART IDENTITY CASCADE");
  serviceId = (await p.query("INSERT INTO services (slug,title,duration_minutes) VALUES ('t','Teeth Cleaning',30) RETURNING id")).rows[0].id;
  staffId = (await p.query("INSERT INTO staff (email,full_name,role,password_hash) VALUES ('s@example.test','S','receptionist','x') RETURNING id")).rows[0].id;
  for (const wd of [1, 2, 3, 4, 5]) await p.query("INSERT INTO business_hours (weekday,opens,closes) VALUES ($1,'08:00','17:00')", [wd]);
  dentistId = (await p.query("INSERT INTO dentists (full_name) VALUES ('Dr Fictional') RETURNING id")).rows[0].id;
  for (const wd of [1, 2, 3, 4, 5]) await p.query("INSERT INTO dentist_availability (dentist_id,weekday,starts,ends) VALUES ($1,$2,'08:00','17:00')", [dentistId, wd]);
  await p.query("INSERT INTO dentist_services VALUES ($1,$2)", [dentistId, serviceId]);
});
beforeEach(async () => {
  await getPool().query("TRUNCATE appointments, notifications RESTART IDENTITY CASCADE; DELETE FROM settings");
  email = new FakeEmail();
});
afterAll(async () => { await getPool().end(); });

const rows = async () => (await getPool().query("SELECT template, recipient, status, attempts, error, provider_message_id, sent_at, next_attempt_at FROM notifications ORDER BY created_at, template")).rows;

describe("dispatch", () => {
  it("sends the patient email and marks it sent only after the provider accepts", async () => {
    await book(1);
    await getPool().query("INSERT INTO settings (key,value) VALUES ('notifications','{\"clinicEmail\":\"clinic@example.test\"}')");
    const s = await run();
    expect(s.sent).toBe(2);
    const r = await rows();
    expect(r.every((x) => x.status === "sent" && x.provider_message_id && x.sent_at)).toBe(true);
    expect(email.sent.map((m) => m.to).sort()).toEqual(["clinic@example.test", "p1@example.test"]);
  });

  it("the emailed manage link really works and carries the reference", async () => {
    const b = await book(1);
    await run({ env: { CLINIC_NOTIFY_EMAIL: "clinic@example.test" } });
    const msg = email.sent.find((m) => m.to === "p1@example.test")!;
    expect(msg.subject).toMatch(/received/i);
    expect(msg.text).toContain(b.reference);
    const url = new URL(msg.text.match(/https?:\/\/\S+/)![0]);
    const found = await lookupForPatient(url.searchParams.get("ref")!, url.searchParams.get("token")!);
    expect(found?.reference).toBe(b.reference);
    const clinicMsg = email.sent.find((m) => m.to === "clinic@example.test")!;
    expect(clinicMsg.text).not.toContain("token="); // clinic copy never carries the patient's private link
  });

  it("escapes HTML in patient-supplied names", async () => {
    await book(1, "09:00", { fullName: "<script>alert(1)</script> Eve" });
    await run({ env: { CLINIC_NOTIFY_EMAIL: "clinic@example.test" } });
    const html = email.sent.map((m) => m.html).join("");
    expect(html).not.toContain("<script>");
    expect(render("booking_received", { reference: "R", patientName: "<b>x</b> y", service: "s", dentist: "d", when: "w", manageUrl: null })!.html).not.toContain("<b>x");
  });

  it("not configured: stays queued with an explanation, nothing is reported sent", async () => {
    await book(1);
    email.configured = false;
    const s = await run({ env: { CLINIC_NOTIFY_EMAIL: "clinic@example.test" } });
    expect(s.sent).toBe(0);
    expect(s.deferred).toBe(2);
    const r = await rows();
    expect(r.every((x) => x.status === "queued" && x.sent_at === null && /not configured/.test(x.error))).toBe(true);
    expect(email.sent).toHaveLength(0);
  });

  it("permanent provider rejection is recorded as failed, with the error", async () => {
    await book(1);
    email.next = { ok: false, error: "Resend 422: invalid address", retryable: false };
    await run({ env: { CLINIC_NOTIFY_EMAIL: "clinic@example.test" } });
    const r = await rows();
    expect(r.every((x) => x.status === "failed" && /422/.test(x.error))).toBe(true);
  });

  it("temporary failure retries with backoff, then fails after the maximum attempts", async () => {
    await book(1);
    email.next = { ok: false, error: "Resend 503: unavailable", retryable: true };
    await run({ env: { CLINIC_NOTIFY_EMAIL: "clinic@example.test" } });
    let r = await rows();
    expect(r[0].status).toBe("queued");
    expect(r[0].attempts).toBe(1);
    expect(new Date(r[0].next_attempt_at).getTime()).toBeGreaterThan(Date.now());
    expect((await run({ env: { CLINIC_NOTIFY_EMAIL: "clinic@example.test" } })).sent).toBe(0); // not due yet
    await getPool().query("UPDATE notifications SET attempts = $1, next_attempt_at = now()", [MAX_ATTEMPTS - 1]);
    await run({ env: { CLINIC_NOTIFY_EMAIL: "clinic@example.test" } });
    r = await rows();
    expect(r.every((x) => x.status === "failed")).toBe(true);
  });

  it("respects notification preferences and missing recipients", async () => {
    await getPool().query("INSERT INTO settings (key,value) VALUES ('notifications','{\"patientRequestEmail\":false}')");
    await book(1);
    await run();
    const r = await rows();
    expect(r.find((x) => x.template === "booking_received")!.status).toBe("skipped");
    const clinic = r.find((x) => x.template === "clinic_new_booking")!;
    expect(clinic.status).toBe("queued"); // waits for configuration instead of failing permanently
    expect(clinic.error).toMatch(/clinic notification email/i);
    expect(email.sent).toHaveLength(0);
    await getPool().query("INSERT INTO settings (key,value) VALUES ('notifications','{\"patientRequestEmail\":false,\"clinicEmail\":\"clinic@example.test\"}') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value; UPDATE notifications SET next_attempt_at = now()");
    await run();
    expect(email.sent.map((m) => m.to)).toEqual(["clinic@example.test"]);
  });

  it("two dispatchers running at once never double-send", async () => {
    for (let i = 1; i <= 4; i++) await book(i, ["09:00", "09:30", "10:00", "10:30"][i - 1]);
    const env = { CLINIC_NOTIFY_EMAIL: "clinic@example.test" };
    await Promise.all([run({ env }), run({ env }), run({ env })]);
    expect(email.sent).toHaveLength(8);
    expect((await rows()).every((x) => x.status === "sent")).toBe(true);
  });
});

describe("lifecycle notifications", () => {
  it("confirm, reschedule and cancel each queue the right patient message", async () => {
    const b = await book(1);
    await getPool().query("DELETE FROM notifications");
    await changeStatus(b.id, "confirmed", staffId);
    await reschedule(b.id, new Date(at("11:00")), staffId, NOW);
    await changeStatus(b.id, "cancelled", staffId);
    expect((await rows()).map((x) => x.template)).toEqual(["booking_confirmed", "booking_rescheduled", "booking_cancelled"]);
    await run();
    const cancelled = email.sent.find((m) => /cancelled/i.test(m.subject))!;
    expect(cancelled.text).not.toContain("token="); // no manage link once closed
  });

  it("a patient cancel request notifies the clinic", async () => {
    const b = await book(1);
    await getPool().query("DELETE FROM notifications");
    await requestCancel(b.reference, b.token);
    const r = await rows();
    expect(r).toHaveLength(1);
    expect(r[0].template).toBe("clinic_patient_request");
  });

  it("staff-booked patients with no email get no patient message", async () => {
    await createBooking({ serviceId, dentistId, startsAt: at("13:00"), fullName: "No Email", phone: "0819999999", email: "no-email@invalid.example", contactMethod: "phone", consent: true }, { now: NOW, status: "confirmed", actorStaffId: staffId, skipPatientEmail: true });
    expect(await rows()).toHaveLength(0);
  });
});

describe("Resend channel", () => {
  const msg = { to: "a@example.test", subject: "s", text: "t", html: "<p>t</p>" };
  const mk = (status: number, body: object) => new ResendEmailChannel({ apiKey: "re_test", from: "Clinic <b@example.test>", fetchImpl: async () => new Response(JSON.stringify(body), { status }) });

  it("returns the provider id on success and sends the expected request", async () => {
    let captured: { url: string; init: RequestInit } | null = null;
    const ch = new ResendEmailChannel({ apiKey: "re_test", from: "Clinic <b@example.test>", fetchImpl: async (url, init) => { captured = { url, init }; return new Response(JSON.stringify({ id: "abc" }), { status: 200 }); } });
    expect(await ch.send(msg)).toEqual({ ok: true, providerId: "abc" });
    expect(captured!.url).toBe("https://api.resend.com/emails");
    expect((captured!.init.headers as Record<string, string>).Authorization).toBe("Bearer re_test");
    expect(JSON.parse(captured!.init.body as string).to).toEqual(["a@example.test"]);
  });
  it("classifies 4xx as permanent and 429/5xx as retryable", async () => {
    expect(await mk(422, { message: "bad" }).send(msg)).toMatchObject({ ok: false, retryable: false });
    expect(await mk(401, { message: "key" }).send(msg)).toMatchObject({ ok: false, retryable: false });
    expect(await mk(429, { message: "slow" }).send(msg)).toMatchObject({ ok: false, retryable: true });
    expect(await mk(500, {}).send(msg)).toMatchObject({ ok: false, retryable: true });
  });
  it("a 200 without an id is not treated as success", async () => {
    expect((await mk(200, {}).send(msg)).ok).toBe(false);
  });
  it("network errors are retryable and do not leak details", async () => {
    const ch = new ResendEmailChannel({ apiKey: "re_test", from: "x@example.test", fetchImpl: async () => { throw new Error("connect to secret-host failed"); } });
    const r = await ch.send(msg);
    expect(r).toMatchObject({ ok: false, retryable: true });
    expect(JSON.stringify(r)).not.toContain("secret-host");
  });
  it("without credentials it reports not configured", async () => {
    const r = await new ResendEmailChannel({}).send(msg);
    expect(r).toMatchObject({ ok: false, notConfigured: true });
  });
});

describe("cron endpoint", () => {
  it("rejects missing or wrong secrets and accepts the right one", async () => {
    const { GET } = await import("@/app/api/cron/notifications/route");
    const call = (auth?: string) => GET(new Request("http://x/api/cron/notifications", { headers: auth ? { authorization: auth } : {} }));
    expect((await call()).status).toBe(401); // no CRON_SECRET configured: closed
    process.env.CRON_SECRET = "s3cret-for-test";
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    expect((await call("Bearer s3cret-for-test")).status).toBe(200);
    delete process.env.CRON_SECRET;
  });
});
