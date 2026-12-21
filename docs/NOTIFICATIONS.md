# Notifications and integrations

## How it works
1. Booking and admin actions write rows to the `notifications` outbox **in the same database transaction** as the change.
2. `processQueue()` (`src/server/notifications/dispatch.ts`) sends due rows. It runs right after the triggering request (`after()`), and again from a cron sweep (`/api/cron/notifications`).
3. A row becomes `sent` **only when the provider accepts it** (Resend returns a message id). Otherwise:
   - provider not configured → stays `queued`, with the reason shown in Admin → Notifications;
   - temporary error (429, 5xx, network) → retried with backoff (2, 4, 8, 16 min), then `failed` after 5 attempts;
   - permanent error (4xx: bad address, unverified domain, bad key) → `failed` immediately with the provider's message;
   - preference switched off or no valid address → `skipped`.
4. Staff can see every message, its status and error in **Admin → Notifications** and retry failed ones.

| Event | Patient | Clinic |
|---|---|---|
| Booking submitted online | "request received" (not a confirmation) | "new booking request" |
| Staff confirms | "confirmed" | – |
| Staff cancels / rejects | "cancelled" | – |
| Staff reschedules | "time changed" | – |
| Patient requests cancel / reschedule | – | "patient request" |

Staff-created bookings for patients without an email send nothing to the patient.
Emails contain the booking reference and a private manage link (only while the booking is active). The clinic copy never contains the patient's link. No medical information is ever included.

## Set up email (Resend)
1. Create a Resend account and **verify a sending domain** (DNS records). Until a domain is verified Resend only delivers to your own address.
2. Create an API key. In Vercel/hosting env vars set:
   - `RESEND_API_KEY`
   - `EMAIL_FROM` e.g. `Dental.nam <bookings@yourdomain.na>` (must be on the verified domain)
   - `CLINIC_NOTIFY_EMAIL` (or set it in Admin → Settings → Notifications)
   - `APP_SECRET` (32+ chars, **required in production**; also signs manage links. Changing it invalidates links already emailed)
   - `CRON_SECRET` (32+ chars)
3. Deploy. Within minutes queued messages are sent. Check Admin → Notifications.

Cost: Resend has a free tier with daily and monthly limits that are plenty for one clinic; paid plans start at a low monthly fee. Verify current limits at resend.com/pricing before launch. Alternative: any SMTP provider by implementing `NotificationChannel` (about 30 lines).

**Not live-tested:** the Resend call is verified against a mocked HTTP layer only (this build environment cannot reach api.resend.com). Do one real test booking after configuring keys.

## Cron
`vercel.json` calls `/api/cron/notifications` once a day at 07:00 UTC (09:00 Windhoek), the most the free Hobby plan allows (a more frequent schedule makes Vercel reject the deployment). Emails are still sent immediately when a booking is made; the cron is only the retry sweep for failures. On a paid Vercel plan you can change it to `*/10 * * * *`. Vercel sends `Authorization: Bearer $CRON_SECRET`; Hobby is not licensed for commercial use. On other hosts call the URL with the same header from any scheduler.

## WhatsApp (future)
`WhatsAppChannel` is a deliberate stub: it never sends. To enable later you need a Meta Business account with verification, a WhatsApp Business phone number, pre-approved message templates (outbound messages outside a 24 h window must use them), and `WHATSAPP_ENABLED=true`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`. Meta charges per conversation/template category; check current pricing. Patient opt-in for WhatsApp must be recorded (the booking form already captures a preferred contact method). Implement `send()` and queue rows with `channel = 'whatsapp'`; the dispatcher, retries, preferences and admin view already work for it.

## Google Maps
The Contact page uses the keyless Google Maps embed (iframe) for the clinic address. No API key or cost. If the clinic later wants a styled/interactive map, use the Maps JavaScript API (billing account and key restricted by HTTP referrer).
