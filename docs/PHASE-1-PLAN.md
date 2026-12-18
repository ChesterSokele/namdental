# NAM Dental Clinic — Phase 1: Research, Architecture & Implementation Plan

Status: **draft for approval**. No application code has been written yet.

## 1. Research findings

### 1.1 Sources inspected
| Source | Status |
|---|---|
| Instagram `dental.nam` | **Not inspected** – blocked by the build environment's network allowlist (access requested). |
| Facebook page `61562334957386` | **Not inspected** – same. |
| Supplied "AI Overview" text | Used as **unverified secondary information**. |
| Logo, photos, staff images | **Not yet supplied.** |

Nothing from the AI Overview is treated as final. Every fact below lives in one editable content file / database table and is marked `verified: false` until the clinic confirms it.

### 1.2 Clinic facts available (all unverified)
- Name: Dental.nam, also listed as *M.U. Kayone Dental Practice* → **the legal/trading name must be confirmed**.
- Address: 22 Wecke Street, Windhoek (behind Wernhil Mall).
- Hours: Mon–Fri 08:00–17:00, Sat 09:30–14:00 (Social). Google Maps lists Mon–Sun 08:00–17:00 → **conflict, clinic must confirm**.
- Phones: bookings +264 81 838 9990 / +264 85 775 5768; WhatsApp +264 85 775 5768; emergencies +264 81 733 3868.
- Dentist: M.U. Kayone, DDS (Instagram handle). Qualifications **not supplied → not displayed**.
- Services mentioned: check-ups, cleanings, fillings, children's visits, whitening, inlays/onlays, crowns, bridges, dentures, braces, clear aligners, implants, intraoral scanning.
- Payments: credit and debit cards. Wheelchair-accessible parking, restroom. Appointments recommended.
- Google rating "5/5 from 3 reviews": **not displayed** (too thin, and no fabricated/aggregate review markup).
- Email, prices, other staff, mission text: **unknown → editable placeholders**.

### 1.3 Brand direction (from brief; to be confirmed against the real logo)
Sky blue primary, navy secondary, white surfaces, green and red as small accents. The official logo will be used untouched; the palette will be sampled from it once supplied.

## 2. Sitemap

Public (statically generated, ISR where content is DB-backed):
- `/` Home
- `/about`
- `/services` and `/services/[slug]` (the "Learn more" target)
- `/team`
- `/contact`
- `/faq`
- `/book` (booking wizard, client-interactive, server-validated)
- `/booking/manage` (patient cancel / reschedule request via reference + emailed token)
- `/privacy`, `/terms`
- `/sitemap.xml`, `/robots.txt`

Admin (`noindex`, auth required):
- `/admin/login`
- `/admin` overview
- `/admin/appointments` (list + calendar day/week/month)
- `/admin/patients`, `/admin/patients/[id]`
- `/admin/staff`
- `/admin/settings/{clinic,hours,services,dentists,booking-rules,notifications,holidays}`
- `/admin/audit-log`

## 3. Application architecture

**Stack:** Next.js (App Router) + React + TypeScript + Tailwind + shadcn/ui + Lucide + Motion (`motion/react`) · Zod · Drizzle ORM · Supabase (Postgres, Auth, Storage) · Resend · Vercel. I'll pin versions that are compatible at install time (verified against the registry before `npm install`).

**Alternatives considered**
- *Drizzle vs Prisma*: Drizzle chosen: plain SQL migrations, lighter on serverless, and the Postgres exclusion constraint and RLS policies are hand-written SQL anyway.
- *Extra dependencies avoided*: calendar built in-house (three views, simple), rate limiting backed by Postgres (no Redis needed at this volume), `Intl` + fixed-offset helpers for time. Charts: one small library (Recharts) via shadcn charts.

**Layering (frontend/backend separation)**
```
src/
  app/(public)/…         server components, static where possible
  app/(admin)/admin/…    server components + guarded server actions
  app/api/…              only: booking submit, availability, cron, webhooks
  server/
    db/                  drizzle schema, client, migrations in /supabase/migrations
    auth/                session, role guards (requireRole)
    booking/             slot engine, create/cancel/reschedule (pure + tx)
    notifications/       outbox, channel interface, email (Resend), whatsapp stub
    audit/ rate-limit/ validation/
  components/ui|site|booking|admin
  content/               typed defaults (services, FAQ, clinic) used until DB-edited
  lib/                   time (Africa/Windhoek), formatting, env
tests/ unit | integration | e2e
```

**Key decisions**
1. **Browser never talks to patient tables.** Public visitors reach the DB only through server routes using a restricted server-side connection. RLS is enabled on every table with *no* anon policies on patient/appointment data; the service-role key exists only in server env.
2. **Roles in our own `staff` table**, not user-editable JWT metadata. Guards run on the server for every page, action and route. MFA enforced for admin roles (Supabase TOTP).
3. **Time:** store `timestamptz` (UTC); all business logic in `Africa/Windhoek` (UTC+2, no DST currently – still derived via IANA zone, not hard-coded).
4. **Data minimisation:** booking collects name, phone, email, contact preference, optional short note. Notes field carries a "do not enter medical details" hint. No diagnosis/clinical records.
5. **Patient self-service without accounts:** booking reference + a random token (only its SHA-256 hash stored) sent by email; cancel/reschedule are *requests* that staff approve.
6. **Content editable without code:** services, FAQ, team, clinic info are DB tables seeded from `src/content`; the public site reads DB with static `revalidateTag` on admin edits.

## 4. Database architecture (PostgreSQL / Supabase)

Core tables (all `uuid` PKs, `created_at/updated_at`, FKs with sensible `ON DELETE` rules):

| Table | Purpose / notable constraints |
|---|---|
| `staff` | `auth_user_id` → `auth.users`, `role` enum (`super_admin`,`clinic_admin`,`receptionist`,`dentist`), `active`. |
| `dentists` | optional `staff_id`, name, title, qualifications (nullable), bio, practice areas, photo path, `bookable`. |
| `services` | slug, title, description, image, `duration_minutes`, `active`, `sort_order`. |
| `dentist_services` | which dentist offers which service. |
| `business_hours` | weekday, open/close, optional per-clinic break. |
| `dentist_availability` | per-dentist weekly hours overriding clinic hours. |
| `holidays` / `time_off` | clinic-wide closures and per-dentist unavailability. |
| `patients` | name, phone, email, `consent_at`, `consent_version`, source (`web`/`manual`), staff notes. Unique-ish match on normalised phone/email for dedup. |
| `appointments` | `reference` (unique, non-guessable), patient, dentist, service, `starts_at`, `ends_at`, `status` enum (`pending`,`confirmed`,`completed`,`cancelled`,`no_show`), `contact_method`, `note`, `token_hash`, `cancel/reschedule request` fields. |
| `notifications` | outbox: channel, template, recipient, `status` (`queued`,`sent`,`failed`), `provider_message_id`, `error`, attempts. Never marks `sent` without provider success. |
| `settings` | key/JSON for clinic info, booking rules (lead time, max horizon, slot interval), notification preferences. |
| `audit_logs` | actor, action, entity, entity id, metadata (no PII payloads), time. Append-only (no UPDATE/DELETE grants). |
| `rate_limits` | key, window, count. |

**Double-booking protection (database-level):**
```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE appointments ADD CONSTRAINT no_overlap
  EXCLUDE USING gist (dentist_id WITH =, tstzrange(starts_at, ends_at) WITH &&)
  WHERE (status IN ('pending','confirmed'));
```
Booking is a single transaction: validate against rules → `INSERT`. An exclusion-violation (`23P01`) returns "slot just taken" and **nothing is confirmed or emailed**. Slot lists are advisory; the constraint is the authority. Cancel/no-show free the slot automatically.

**RLS:** enabled everywhere. Staff policies check `staff.role`; dentists see only their own appointments and the patient fields needed for them. No anonymous reads on patients/appointments; public reads limited to active services/dentists/hours via views or server-side queries.

Migrations: plain SQL in `supabase/migrations`, Drizzle schema mirrors them. Seed data is clearly labelled fictional and only loaded in development.

## 5. Booking engine
1. Inputs: service (duration), dentist (or "any available"), date.
2. Open windows = clinic hours ∩ dentist availability − holidays − time off − existing active appointments − lead-time/buffer rules.
3. Slots generated on the clinic's slot interval; duration from service.
4. Client polls/refetches availability on date change; final authority is the insert.
5. "Any dentist" assigns server-side inside the transaction.
6. Wizard: service → dentist → date → time → details+consent → review → submit → confirmation (reference shown + emailed). Mobile-first, one decision per screen, keyboard and screen-reader friendly.

## 6. Notifications
Outbox pattern: the booking transaction writes `notifications` rows; a sender (immediate attempt + Vercel Cron retry) calls a `NotificationChannel` interface (`EmailChannel` via Resend now; `WhatsAppChannel` stub behind a feature flag, Meta templates required later). Failures are recorded and shown in admin, not hidden. Events: request received (patient + clinic), confirmed, cancelled, rescheduled.

## 7. Security & privacy
Server-side Zod validation, parameterised queries (Drizzle), Postgres-backed rate limiting on booking/lookup endpoints, honeypot + optional Cloudflare Turnstile, CSRF via same-site cookies + Origin checks on mutating routes/server actions, strict security headers/CSP, HTTPS only, password policy + MFA for admins, audit log on admin reads/writes of patient data, no PII or tokens in logs, `noindex` on admin and manage pages, secrets only in env (`.env.example`).

**Legal items needing professional verification (not assumed):**
- Namibia's data protection status (Data Protection Bill/Act, current in-force position) and whether registration/consent wording is required.
- Health-professional advertising and disclosure rules (e.g. Health Professions Council of Namibia) for website content, "before/after" images, and testimonials.
- Cross-border storage: choose a Supabase region (nearest practical is Europe or South Africa) and disclose in the privacy notice.
- Retention periods for patient/booking data.
- Written consent for patient photos.

## 8. Design system
- **Colours** (provisional until logo): sky 500 `#0EA5E9` family as primary scale; navy 900 `#0B2545` for text/depth; white/`#F7FAFD` surfaces; green `#16A34A` success accent; red `#DC2626` alerts only. All text pairs checked ≥ 4.5:1 (WCAG 2.2 AA).
- **Glass** tokens: `bg-white/70 + backdrop-blur-xl + 1px white/40 border + soft navy shadow`; used on nav, cards and floating panels only; solid fallback when `prefers-reduced-transparency`/no `backdrop-filter`; body text always on near-opaque surfaces.
- **Type:** one variable sans via `next/font` (Inter or Geist), generous line height, fluid scale.
- **Shape:** 16–24px radii, 8px spacing grid, layered elevation.
- **Motion:** Motion `LazyMotion` (small bundle); fade/slide-up reveals, count-up stats, hover lift, slow floating blobs (transform/opacity only), page transitions; all gated by `useReducedMotion`.
- Components: shadcn/ui base (Button, Dialog, Accordion, Calendar, Tabs, Table, Form…) re-skinned with tokens.

## 9. SEO / performance
SSG/ISR public pages, `next/image`, `next/font`, per-page metadata + Open Graph + canonicals, `sitemap.ts`, `robots.ts`, JSON-LD `Dentist` / `LocalBusiness` (address, phone, hours, only verified data; **no AggregateRating/Review** unless real, verifiable reviews are supplied). Copy targets "dentist in Windhoek / Namibia", "dental clinic Windhoek", "book dentist appointment Namibia" naturally. Lighthouse budget: LCP < 2.5s, CLS < 0.1, INP < 200ms.

## 10. Testing strategy
- Vitest unit: slot engine, timezone, validation, role guards.
- Integration (real Postgres): concurrent inserts hit exclusion constraint; RLS denies anon reads; cancel/reschedule; audit append-only.
- Playwright e2e: full booking on mobile viewport, admin confirm flow, role permissions, axe accessibility checks.
- Failure injection: Resend failure leaves notification `failed`; DB error surfaces friendly message.

## 11. Cost notes (verify current pricing before purchase)
- Supabase: free tier works for development; production should use Pro (~US$25/mo) for backups/PITR options.
- Vercel: Hobby is non-commercial; a commercial clinic site needs Pro (~US$20/user/mo). Alternative: self-host on a VPS.
- Resend: free tier covers low volume (limits apply); needs a verified sending domain.
- WhatsApp Business Cloud API: per-conversation/template fees from Meta + business verification; deferred.
- Domain (`.na` registrar fees) and optional Google Maps API key (embed iframe needs no key).

## 12. Implementation plan
| Phase | Deliverables | Needs from you |
|---|---|---|
| 2 Design & frontend | Scaffold, tokens, nav/footer, Home, About, Services (+detail), Team, Contact, FAQ, animations | Logo, photos, confirmed facts |
| 3 Backend & DB | Migrations, RLS, auth, slot engine, booking API, patients | Supabase project (or I use local Postgres for dev) |
| 4 Admin | Overview + charts, appointments list/calendar, CRM, staff, settings | — |
| 5 Integrations | Resend outbox, WhatsApp scaffold, Maps embed | Resend key + domain |
| 6 Testing | Suites above, fixes | — |
| 7 Deployment | Docs: migrations, env vars, admin bootstrap, backups, maintenance | Vercel/Supabase accounts |

## 13. Open questions
1. Legal trading name: *Dental.nam* or *M.U. Kayone Dental Practice*?
2. Confirm opening hours (Sat? Sunday?), lunch break, appointment durations per service.
3. Dentists/staff: names, titles, credentials you're happy to publish, photos + consent.
4. Which of the listed services should go live, with any price policy?
5. Clinic email, notification recipient address, sending domain.
6. Is a "no medical details in notes" policy acceptable?
7. Hosting preference (Vercel + Supabase as specified, or alternatives)?
