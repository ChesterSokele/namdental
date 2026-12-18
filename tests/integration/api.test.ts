import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: () => {} }));
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST ?? "postgres://namdental:namdental_dev@localhost:5432/namdental_test";

const { getPool } = await import("@/server/db/pool");
const bookings = await import("@/app/api/bookings/route");
const availability = await import("@/app/api/availability/route");
const { seedFixture } = await import("../helpers/seed");
const { zonedToUtc, dateInTz, addDays } = await import("@/lib/time");

let fx: Awaited<ReturnType<typeof seedFixture>>;
let date = "";
let ipCounter = 0;
const ip = () => `10.2.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`;

beforeAll(async () => {
  fx = await seedFixture();
  const d = new Date(Date.now() + 5 * 86400000);
  date = dateInTz(d);
  while ([0, 6].includes(new Date(date + "T12:00:00Z").getUTCDay())) date = addDays(date, 1);
});
beforeEach(async () => { await getPool().query("TRUNCATE appointments, notifications, patients, rate_limits RESTART IDENTITY CASCADE"); });
afterAll(async () => { await getPool().end(); });

const valid = (over: Record<string, unknown> = {}) => ({
  serviceId: fx.serviceId, dentistId: "any", startsAt: zonedToUtc(date, "10:00").toISOString(), fullName: "Api Tester", phone: "081 555 0100",
  email: "api@example.test", contactMethod: "email", consent: true, ...over,
});
const post = (body: unknown, headers: Record<string, string> = {}, rawBody?: string) =>
  bookings.POST(new Request("http://localhost:3000/api/bookings", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost:3000", host: "localhost:3000", "x-forwarded-for": ip(), ...headers }, body: rawBody ?? JSON.stringify(body) }));

describe("POST /api/bookings", () => {
  it("creates a booking and returns only the patient's own reference", async () => {
    const r = await post(valid());
    expect(r.status).toBe(201);
    const j = await r.json();
    expect(Object.keys(j).sort()).toEqual(["reference", "startsAt", "token"]);
    expect(j.reference).toMatch(/^ND-/);
  });
  it.each([
    ["missing consent", { consent: false }], ["bad email", { email: "nope" }], ["short name", { fullName: "A" }], ["bad phone", { phone: "abc" }],
    ["bad service id", { serviceId: "123" }], ["bad time", { startsAt: "tomorrow" }], ["bad contact method", { contactMethod: "pigeon" }],
    ["note too long", { note: "x".repeat(301) }], ["honeypot filled", { website: "http://spam" }],
  ])("rejects %s with 400 and no database row", async (_n, over) => {
    const r = await post(valid(over));
    expect(r.status).toBe(400);
    expect((await getPool().query("SELECT count(*)::int n FROM appointments")).rows[0].n).toBe(0);
  });
  it("rejects malformed JSON", async () => { expect((await post(null, {}, "{not json")).status).toBe(400); });
  it("rejects cross-origin and origin-less posts (CSRF)", async () => {
    expect((await post(valid(), { origin: "https://evil.example" })).status).toBe(403);
    const noOrigin = await bookings.POST(new Request("http://localhost:3000/api/bookings", { method: "POST", headers: { "content-type": "application/json", host: "localhost:3000" }, body: JSON.stringify(valid()) }));
    expect(noOrigin.status).toBe(403);
  });
  it("returns 409 for a slot that was just taken, and does not double book", async () => {
    expect((await post(valid())).status).toBe(201);
    const r = await post(valid({ fullName: "Second Person", dentistId: fx.d1 }), {});
    // 'any' went to the first dentist; requesting the same dentist+time conflicts
    const first = (await getPool().query("SELECT dentist_id FROM appointments")).rows[0].dentist_id;
    const again = await post(valid({ fullName: "Third Person", dentistId: first }));
    expect(again.status).toBe(409);
    expect((await again.json()).error).toMatch(/taken/i);
    void r;
    expect((await getPool().query("SELECT count(*)::int n FROM appointments WHERE dentist_id = $1", [first])).rows[0].n).toBe(1);
  });
  it("rejects times outside opening hours", async () => {
    expect((await post(valid({ startsAt: zonedToUtc(date, "03:00").toISOString() }))).status).toBe(409);
  });
  it("rate-limits repeated attempts from one address", async () => {
    const same = { "x-forwarded-for": "203.0.113.9" };
    const codes: number[] = [];
    for (let i = 0; i < 7; i++) codes.push((await post(valid({ startsAt: zonedToUtc(date, `${8 + i}:00`).toISOString() }), same)).status);
    expect(codes.slice(0, 5).every((c) => c === 201)).toBe(true);
    expect(codes.slice(5)).toEqual([429, 429]);
  });
  it("on a database failure returns a friendly 500 that leaks nothing", async () => {
    const boom = new Error("password authentication failed for user secretdbuser at 10.9.9.9");
    // pool.query() calls connect(callback) internally, so the stub must honour both call styles.
    const spy = vi.spyOn(getPool(), "connect").mockImplementation(((cb?: (e: Error) => void) => {
      if (typeof cb === "function") { cb(boom); return undefined; }
      return Promise.reject(boom);
    }) as never);
    let r: Response;
    try { r = await post(valid()); } finally { spy.mockRestore(); }
    expect(r.status).toBe(500);
    const text = await r.text();
    expect(text).toMatch(/could not save/i);
    expect(text).not.toMatch(/secretdbuser|10\.9\.9\.9|password/i);
  });
});

describe("GET /api/availability", () => {
  const get = (qs: string, ipAddr = ip()) => availability.GET(new Request(`http://localhost:3000/api/availability?${qs}`, { headers: { "x-forwarded-for": ipAddr } }));
  it("returns only times and dentist ids", async () => {
    await post(valid());
    const r = await get(`serviceId=${fx.serviceId}&date=${date}`);
    expect(r.status).toBe(200);
    const raw = await r.text();
    expect(raw).not.toMatch(/Api Tester|api@example|081|patient|reference/i);
    const j = JSON.parse(raw);
    expect(j.dentists.length).toBe(2);
    expect(r.headers.get("cache-control")).toBe("no-store");
  });
  it("hides a taken slot only for the dentist who holds it", async () => {
    await post(valid());
    const taken = zonedToUtc(date, "10:00").toISOString();
    const j = await (await get(`serviceId=${fx.serviceId}&date=${date}`)).json();
    expect(j.dentists.filter((d: { slots: string[] }) => d.slots.includes(taken))).toHaveLength(1);
  });
  it("validates input", async () => {
    expect((await get("serviceId=abc&date=2030-01-01")).status).toBe(400);
    expect((await get(`serviceId=${fx.serviceId}&date=31-12-2030`)).status).toBe(400);
    expect((await get("")).status).toBe(400);
  });
  it("returns no slots on weekends, holidays and out-of-range dates", async () => {
    const sat = (() => { let d = date; while (new Date(d + "T12:00:00Z").getUTCDay() !== 6) d = addDays(d, 1); return d; })();
    expect((await (await get(`serviceId=${fx.serviceId}&date=${sat}`)).json()).dentists).toEqual([]);
    await getPool().query("INSERT INTO holidays VALUES ($1,'t')", [date]);
    expect((await (await get(`serviceId=${fx.serviceId}&date=${date}`)).json()).dentists).toEqual([]);
    expect((await (await get(`serviceId=${fx.serviceId}&date=2020-01-01`)).json()).dentists).toEqual([]);
    expect((await (await get(`serviceId=${fx.serviceId}&date=2090-01-01`)).json()).dentists).toEqual([]);
    await getPool().query("DELETE FROM holidays");
  });
  it("is rate limited", async () => {
    const same = "198.51.100.7";
    let last = 200;
    for (let i = 0; i < 62; i++) last = (await get(`serviceId=${fx.serviceId}&date=${date}`, same)).status;
    expect(last).toBe(429);
  });
});
