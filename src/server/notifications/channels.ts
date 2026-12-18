export type OutboundMessage = { to: string; subject: string; text: string; html: string };

export type SendResult =
  | { ok: true; providerId: string }
  | { ok: false; error: string; retryable: boolean; notConfigured?: boolean };

/** A delivery channel. Email ships now; WhatsApp plugs in by implementing the same interface. */
export interface NotificationChannel {
  readonly name: "email" | "whatsapp";
  isConfigured(): boolean;
  send(msg: OutboundMessage): Promise<SendResult>;
}

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

/** Resend REST API via fetch (no SDK dependency). Never logs recipients, bodies or the API key. */
export class ResendEmailChannel implements NotificationChannel {
  readonly name = "email" as const;
  constructor(private readonly opts: { apiKey?: string; from?: string; fetchImpl?: FetchLike } = {}) {}

  private get apiKey() { return this.opts.apiKey ?? process.env.RESEND_API_KEY; }
  private get from() { return this.opts.from ?? process.env.EMAIL_FROM; }

  isConfigured() { return Boolean(this.apiKey && this.from); }

  async send(msg: OutboundMessage): Promise<SendResult> {
    if (!this.isConfigured()) return { ok: false, error: "Email provider not configured (RESEND_API_KEY / EMAIL_FROM)", retryable: true, notConfigured: true };
    const doFetch = this.opts.fetchImpl ?? fetch;
    try {
      const res = await doFetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: this.from, to: [msg.to], subject: msg.subject, text: msg.text, html: msg.html }),
        signal: AbortSignal.timeout(10_000),
      });
      const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
      if (res.ok && body.id) return { ok: true, providerId: body.id };
      // 429 and 5xx are worth retrying; other 4xx (bad address, unverified domain, bad key) are not.
      const retryable = res.status === 429 || res.status >= 500;
      return { ok: false, error: `Resend ${res.status}: ${body.message ?? body.name ?? "request failed"}`.slice(0, 300), retryable };
    } catch (e) {
      return { ok: false, error: `Email request failed: ${(e as Error).name}`, retryable: true };
    }
  }
}

/**
 * WhatsApp Business Cloud API scaffold. Intentionally NOT active: it needs a verified Meta
 * business, a phone number id, an access token and pre-approved message templates. Until
 * WHATSAPP_ENABLED=true plus credentials exist it reports "not configured" and sends nothing.
 */
export class WhatsAppChannel implements NotificationChannel {
  readonly name = "whatsapp" as const;
  isConfigured() { return process.env.WHATSAPP_ENABLED === "true" && Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN); }
  async send(): Promise<SendResult> {
    return { ok: false, error: "WhatsApp channel is not implemented yet (needs approved Meta templates)", retryable: false, notConfigured: true };
  }
}

export const defaultChannels = (): Record<"email" | "whatsapp", NotificationChannel> => ({ email: new ResendEmailChannel(), whatsapp: new WhatsAppChannel() });
