import { createHash, createHmac, randomBytes } from "node:crypto";
import { query } from "./db/pool";

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
export function newReference(): string {
  const bytes = randomBytes(8);
  return "ND-" + Array.from(bytes, (b) => REF_ALPHABET[b % REF_ALPHABET.length]).join("");
}

/** Postgres-backed fixed-window rate limiter. Returns true when the call is allowed. */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const bucket = Math.floor(Date.now() / 1000 / windowSeconds) * windowSeconds;
  const r = await query<{ hits: number }>(
    `INSERT INTO rate_limits (key, window_start) VALUES ($1, to_timestamp($2))
     ON CONFLICT (key, window_start) DO UPDATE SET hits = rate_limits.hits + 1 RETURNING hits`,
    [sha256(key), bucket],
  );
  if (Math.random() < 0.01) await query("DELETE FROM rate_limits WHERE window_start < now() - interval '1 day'");
  return r.rows[0].hits <= limit;
}

export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown";
}

/** CSRF defence for cookie-less public JSON endpoints and any mutating route: same-origin only. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try { return new URL(origin).host === host; } catch { return false; }
}

export function normalizePhone(raw: string): string {
  const d = raw.replace(/\D/g, "");
  if (d.startsWith("264")) return d;
  if (d.startsWith("0")) return "264" + d.slice(1);
  return d;
}

/**
 * Booking-manage token derived from the reference with a server secret. Only its SHA-256 is stored,
 * yet notification emails can rebuild the manage link later without keeping a plaintext secret.
 */
export function appointmentToken(reference: string): string {
  const secret = process.env.APP_SECRET;
  if (!secret || (process.env.NODE_ENV === "production" && secret.length < 32)) throw new Error("APP_SECRET must be set (32+ characters in production)");
  return createHmac("sha256", secret).update("manage:" + reference).digest("base64url");
}
