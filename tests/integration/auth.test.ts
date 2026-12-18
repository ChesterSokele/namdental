import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ jar: new Map<string, string>(), headers: new Headers() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (k: string) => (h.jar.has(k) ? { value: h.jar.get(k)! } : undefined), set: (k: string, v: string) => void h.jar.set(k, v), delete: (k: string) => void h.jar.delete(k) }),
  headers: async () => h.headers,
}));

process.env.DATABASE_URL = process.env.DATABASE_URL_TEST ?? "postgres://namdental:namdental_dev@localhost:5432/namdental_test";
const { getPool } = await import("@/server/db/pool");
const { login, logout, getCurrentStaff, requirePermission } = await import("@/server/auth/session");
const { hashPassword, verifyPassword, passwordPolicyError } = await import("@/server/auth/password");
const { seedFixture, TEST_PASSWORD } = await import("../helpers/seed");

let fx: Awaited<ReturnType<typeof seedFixture>>;
beforeAll(async () => { fx = await seedFixture(); });
beforeEach(async () => {
  h.jar.clear(); h.headers = new Headers({ "x-forwarded-for": `10.0.0.${Math.floor(Math.random() * 250)}` });
  await getPool().query("TRUNCATE rate_limits; DELETE FROM sessions; UPDATE staff SET failed_attempts = 0, locked_until = NULL, active = true");
});
afterAll(async () => { await getPool().end(); });

const redirectTarget = async (fn: () => Promise<unknown>) => {
  try { await fn(); } catch (e) { const d = (e as { digest?: string }).digest ?? ""; if (d.startsWith("NEXT_REDIRECT")) return d.split(";")[2]; throw e; }
  return null;
};

describe("passwords", () => {
  it("hashes with unique salts and verifies correctly", async () => {
    const a = await hashPassword("Abcdefghij12"), b = await hashPassword("Abcdefghij12");
    expect(a).not.toBe(b);
    expect(a).not.toContain("Abcdefghij12");
    expect(await verifyPassword("Abcdefghij12", a)).toBe(true);
    expect(await verifyPassword("abcdefghij12", a)).toBe(false);
    expect(await verifyPassword("x", "garbage")).toBe(false);
  });
  it("enforces the policy", () => {
    expect(passwordPolicyError("short1A")).toMatch(/12/);
    expect(passwordPolicyError("alllowercase1234")).toMatch(/upper/);
    expect(passwordPolicyError("GoodPassw0rdHere")).toBeNull();
  });
});

describe("login", () => {
  it("signs in, sets an httpOnly-style opaque token, and resolves the staff member", async () => {
    expect(await login(fx.staff.reception.email, TEST_PASSWORD)).toEqual({ ok: true });
    const token = h.jar.get("nd_session")!;
    expect(token.length).toBeGreaterThan(30);
    const stored = await getPool().query("SELECT token_hash FROM sessions");
    expect(stored.rows[0].token_hash).not.toBe(token); // only a hash is stored
    expect((await getCurrentStaff())?.role).toBe("receptionist");
  });
  it("accepts email in any case", async () => { expect((await login("RC@T.TEST", TEST_PASSWORD)).ok).toBe(true); });
  it("gives the same generic error for unknown email and wrong password", async () => {
    const a = await login("nobody@t.test", "whatever-123-ABC"), b = await login(fx.staff.reception.email, "wrong-123-ABCDEFG");
    expect(a).toEqual(b);
    expect(a).toEqual({ ok: false, error: "Invalid email or password." });
    expect(h.jar.has("nd_session")).toBe(false);
  });
  it("locks the account after 5 failures, even for the right password", async () => {
    for (let i = 0; i < 5; i++) await login(fx.staff.reception.email, "bad-password-1A");
    expect((await login(fx.staff.reception.email, TEST_PASSWORD)).ok).toBe(false);
    await getPool().query("UPDATE staff SET locked_until = now() - interval '1 minute'");
    expect((await login(fx.staff.reception.email, TEST_PASSWORD)).ok).toBe(true);
  });
  it("resets the failure counter on success", async () => {
    for (let i = 0; i < 3; i++) await login(fx.staff.reception.email, "bad-password-1A");
    await login(fx.staff.reception.email, TEST_PASSWORD);
    expect((await getPool().query("SELECT failed_attempts FROM staff WHERE email = 'rc@t.test'")).rows[0].failed_attempts).toBe(0);
  });
  it("rejects inactive accounts", async () => {
    await getPool().query("UPDATE staff SET active = false WHERE email = 'rc@t.test'");
    expect((await login(fx.staff.reception.email, TEST_PASSWORD)).ok).toBe(false);
  });
  it("rate-limits by IP regardless of credentials", async () => {
    let last: { ok: boolean; error?: string } = { ok: true };
    for (let i = 0; i < 11; i++) last = await login("nobody@t.test", "x-ABCDEFGH-1");
    expect(last).toEqual({ ok: false, error: "Too many attempts. Try again later." });
  });
  it("audits failures without recording the password", async () => {
    await login(fx.staff.reception.email, "bad-password-1A");
    const l = await getPool().query("SELECT action, metadata FROM audit_logs WHERE action = 'login_failed' ORDER BY id DESC LIMIT 1");
    expect(JSON.stringify(l.rows[0])).not.toContain("bad-password");
  });
});

describe("sessions", () => {
  it("logout invalidates the server-side session", async () => {
    await login(fx.staff.reception.email, TEST_PASSWORD);
    const token = h.jar.get("nd_session")!;
    await logout();
    h.jar.set("nd_session", token); // a copied cookie must no longer work
    expect(await getCurrentStaff()).toBeNull();
  });
  it("expired sessions are rejected", async () => {
    await login(fx.staff.reception.email, TEST_PASSWORD);
    await getPool().query("UPDATE sessions SET expires_at = now() - interval '1 second'");
    expect(await getCurrentStaff()).toBeNull();
  });
  it("deactivating a user kills access immediately", async () => {
    await login(fx.staff.reception.email, TEST_PASSWORD);
    await getPool().query("UPDATE staff SET active = false WHERE email = 'rc@t.test'");
    expect(await getCurrentStaff()).toBeNull();
  });
  it("a forged or random token gets nothing", async () => {
    h.jar.set("nd_session", "x".repeat(43));
    expect(await getCurrentStaff()).toBeNull();
  });
});

describe("guards", () => {
  it("send anonymous users to login and wrong roles to the denied page", async () => {
    expect(await redirectTarget(() => requirePermission("patients:view"))).toBe("/admin/login");
    await login(fx.staff.dentist1.email, TEST_PASSWORD);
    expect(await redirectTarget(() => requirePermission("patients:view"))).toBe("/admin?denied=1");
    expect(await redirectTarget(() => requirePermission("appointments:own"))).toBeNull();
  });
});
