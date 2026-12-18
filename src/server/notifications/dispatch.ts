import { query, withTransaction } from "../db/pool";
import { getNotificationPrefs, type NotificationPrefs } from "../admin/settings";
import { appointmentToken } from "../security";
import { formatDateTime } from "@/lib/time";
import { defaultChannels, type NotificationChannel } from "./channels";
import { manageUrlFor, render } from "./templates";

export const MAX_ATTEMPTS = 5;
const PREF_FOR: Record<string, keyof NotificationPrefs> = {
  booking_received: "patientRequestEmail", booking_confirmed: "patientConfirmationEmail", booking_cancelled: "patientCancelEmail",
  booking_rescheduled: "patientCancelEmail", clinic_new_booking: "clinicNewBookingEmail", clinic_patient_request: "clinicNewBookingEmail",
};

type Row = { id: string; appointment_id: string | null; channel: "email" | "whatsapp"; template: string; recipient: string; payload: { kind?: string }; attempts: number };
type Ctx = { reference: string; status: string; starts_at: Date; patient_name: string; service: string; dentist: string };

export type DispatchSummary = { sent: number; failed: number; skipped: number; deferred: number; retrying: number };

const backoffMinutes = (attempts: number) => Math.min(2 ** attempts, 60);

/**
 * Process due outbox rows. A row is only ever marked 'sent' when the provider accepted it.
 * Safe to run concurrently (FOR UPDATE SKIP LOCKED) from request hooks and cron.
 */
export async function processQueue(opts: { limit?: number; channels?: Partial<Record<"email" | "whatsapp", NotificationChannel>>; env?: { CLINIC_NOTIFY_EMAIL?: string } } = {}): Promise<DispatchSummary> {
  const channels = { ...defaultChannels(), ...opts.channels };
  const prefs = await getNotificationPrefs();
  const clinicEmail = prefs.clinicEmail || opts.env?.CLINIC_NOTIFY_EMAIL || process.env.CLINIC_NOTIFY_EMAIL || "";
  const sum: DispatchSummary = { sent: 0, failed: 0, skipped: 0, deferred: 0, retrying: 0 };

  for (let i = 0; i < (opts.limit ?? 20); i++) {
    const outcome = await withTransaction(async (c) => {
      const r = await c.query<Row>(
        `SELECT id, appointment_id, channel, template, recipient, payload, attempts FROM notifications
         WHERE status = 'queued' AND next_attempt_at <= now() ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED`);
      const n = r.rows[0];
      if (!n) return "empty" as const;
      const finish = async (status: "sent" | "failed" | "skipped", error: string | null, providerId: string | null = null) => {
        await c.query("UPDATE notifications SET status = $2::notification_status, error = $3, provider_message_id = $4, attempts = attempts + 1, sent_at = CASE WHEN $2::notification_status = 'sent' THEN now() END WHERE id = $1", [n.id, status, error, providerId]);
        return status;
      };

      const prefKey = PREF_FOR[n.template];
      if (prefKey && prefs[prefKey] === false) return finish("skipped", "Disabled in notification preferences");

      const to = n.recipient === "clinic" ? clinicEmail : n.recipient;
      if (!to) {
        // Config problem, not a delivery failure: wait in the queue until a clinic email is set.
        await c.query("UPDATE notifications SET error = $2, next_attempt_at = now() + interval '10 minutes' WHERE id = $1", [n.id, "No clinic notification email configured (Settings → Notifications)"]);
        return "deferred" as const;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || to.endsWith("@invalid.example")) return finish("skipped", "No valid recipient address");

      if (!n.appointment_id) return finish("failed", "Appointment no longer exists");
      const a = (await c.query<Ctx>(
        `SELECT a.reference, a.status, a.starts_at, p.full_name patient_name, s.title service, d.full_name dentist
         FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN services s ON s.id = a.service_id JOIN dentists d ON d.id = a.dentist_id WHERE a.id = $1`, [n.appointment_id])).rows[0];
      if (!a) return finish("failed", "Appointment no longer exists");

      const active = ["pending", "confirmed"].includes(a.status);
      const rendered = render(n.template, {
        reference: a.reference, patientName: a.patient_name, service: a.service, dentist: a.dentist, when: formatDateTime(a.starts_at),
        manageUrl: active ? manageUrlFor(a.reference, appointmentToken(a.reference)) : null, kind: n.payload.kind,
      });
      if (!rendered) return finish("failed", `Unknown template ${n.template}`);

      const channel = channels[n.channel];
      if (!channel.isConfigured()) {
        // Honest state: stays queued with an explanation; picked up automatically once configured.
        await c.query("UPDATE notifications SET error = $2, next_attempt_at = now() + interval '10 minutes' WHERE id = $1", [n.id, `${n.channel} provider not configured`]);
        return "deferred" as const;
      }
      const res = await channel.send({ to, ...rendered });
      if (res.ok) return finish("sent", null, res.providerId);
      const attempts = n.attempts + 1;
      if (!res.retryable || attempts >= MAX_ATTEMPTS) return finish("failed", res.error);
      await c.query("UPDATE notifications SET attempts = $2, error = $3, next_attempt_at = now() + $4 * interval '1 minute' WHERE id = $1", [n.id, attempts, res.error, backoffMinutes(attempts)]);
      return "retrying" as const;
    });
    if (outcome === "empty") break;
    sum[outcome]++;
  }
  return sum;
}

/** Fire-and-forget attempt that must never break the request that triggered it. */
export async function dispatchSafely(): Promise<void> {
  try { await processQueue({ limit: 10 }); } catch (e) { console.error("notification dispatch failed", (e as Error).message); }
}

export async function retryFailed(id: string) {
  await query("UPDATE notifications SET status = 'queued', attempts = 0, error = NULL, next_attempt_at = now() WHERE id = $1 AND status = 'failed'", [id]);
}
