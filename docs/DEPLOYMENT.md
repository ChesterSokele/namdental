# Deployment guide (Phase 7)

The app is a single Next.js 16 server (Node 22+) plus a PostgreSQL 16 database. There is no Firebase and no
vendor lock-in: the database is reached with plain `DATABASE_URL`, so any Postgres host works.

> Prices, plan limits and region lists below change. Check each provider's current pricing and terms before
> choosing. Namibian data-protection obligations (hosting location, retention, breach notification, consent)
> must be confirmed with a qualified professional before go-live.

## 1. What you need

| Piece | Options | Notes |
|---|---|---|
| App hosting | Vercel (easiest), or any VPS/PaaS running `npm run build && npm start` | Vercel **Hobby is non-commercial and only allows daily crons**; a clinic needs Pro (or a VPS) |
| PostgreSQL 16+ | Supabase, Neon, Railway, managed Postgres at any cloud, or your own VPS | Use a paid tier with automatic backups for real patient data. Pick the region closest to Windhoek that the provider offers |
| Email | Resend (free tier exists) | Needs a verified sending domain: see `docs/NOTIFICATIONS.md` |
| Domain | Any registrar (`.na` via an accredited registrar) | Needed for HTTPS and for email DNS records |

## 2. Environment variables

Set all of these on the host (never commit them; `.env` is git-ignored). Names with no `NEXT_PUBLIC_` prefix are server-only.

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | yes | `postgres://user:pass@host:5432/db?sslmode=require`. Managed hosts need `sslmode=require`. On serverless hosts use the provider's **pooled** connection string for the app |
| `NEXT_PUBLIC_SITE_URL` | yes | Public origin, e.g. `https://www.example.na` (no trailing slash). Used in links, sitemap and emails |
| `APP_SECRET` | yes | 32+ random characters (`openssl rand -hex 32`). Signs booking-manage links. **Production refuses short values.** Changing it invalidates every existing manage link |
| `CRON_SECRET` | yes | Random string (`openssl rand -hex 32`). The cron endpoint requires `Authorization: Bearer <value>`; Vercel sends it automatically when this variable is set |
| `RESEND_API_KEY` | for email | Resend API key. Without it, notifications are skipped, not lost |
| `EMAIL_FROM` | for email | e.g. `Dental.nam <bookings@your-verified-domain>` |
| `CLINIC_NOTIFY_EMAIL` | for email | Where "new booking" alerts go. Until set, those alerts stay queued |
| `WHATSAPP_ENABLED` | no | Keep `false`. The WhatsApp channel is a stub that never sends |
| `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN` | no | Future use only |
| `ADMIN_PASSWORD` | one-off | Only when running `create-admin` (section 5). Do not store it on the host |
| `DATABASE_URL_TEST` | dev only | Tests only. Never point it at production |

Database credentials and keys must only ever live in these server-side variables. The browser never connects to the database.

## 3. Database setup and migrations

1. Create an empty PostgreSQL 16 database and a dedicated user that owns it (not a superuser).
2. Run migrations with a **direct** (non-pooled) connection string from your computer or CI:
   ```bash
   DATABASE_URL="postgres://…?sslmode=require" npm run db:migrate   # applies db/migrations/*.sql in order, once each
   DATABASE_URL="postgres://…?sslmode=require" npm run db:seed      # services, opening hours, booking rules (30-min placeholders)
   ```
   (`db:migrate` reads `.env` via `--env-file`; either put the URL in a local `.env` or use `npx tsx scripts/migrate.ts "<url>"`.)
3. Never run `db:seed:dev`. It creates fictional `@example.test` staff with a known password.
4. Applied migrations are recorded in `schema_migrations`; re-running is safe. Each migration runs in a transaction.
5. **Future schema changes:** add a new numbered file (`003_….sql`). Never edit an applied migration. Take a backup first, run migrations *before* deploying code that needs them, and keep changes additive (add columns/tables) so the old code keeps working during rollout.
6. Double-booking protection is enforced by a database exclusion constraint, so it holds even with several app instances.

## 4. Deploying the app

### Option A: Vercel + managed Postgres (recommended)
1. Push the repo to GitHub and import it in Vercel (framework: Next.js; build `npm run build`).
2. Add the environment variables from section 2 for the *Production* environment.
3. `vercel.json` schedules the retry sweep `/api/cron/notifications` once a day (Hobby-safe; emails still send immediately at booking time). **A schedule more frequent than daily makes Vercel reject the deployment on Hobby.** On Pro, change it to `*/10 * * * *`.
4. Set the custom domain; Vercel issues HTTPS. Then set `NEXT_PUBLIC_SITE_URL` to that domain and redeploy.
5. Verify: open `/`, make a test booking, open `/admin`, and `curl -i -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/cron/notifications` (should return 200; without the header, 401).

### Option B: VPS (Ubuntu, Node 22, Postgres local or managed)
```bash
git clone <repo> && cd namdental && npm ci
# put env vars in /etc/namdental.env (chmod 600), then:
npm run build
set -a; . /etc/namdental.env; set +a; npm start -- -p 3000   # run under systemd, see below
```
- Run it under systemd (`EnvironmentFile=/etc/namdental.env`, `Restart=always`) behind Caddy or nginx for HTTPS (Caddy gets certificates automatically).
- There is no Vercel cron, so add a system cron job:
  `*/10 * * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/cron/notifications >/dev/null`
- Firewall: expose only 80/443 (and SSH from your IP); keep Postgres off the public internet.
- Deploying an update: `git pull && npm ci && npm run build`, run any new migrations, restart the service.

### Production security notes
- CSP, HSTS, `X-Frame-Options: DENY` and `nosniff` are applied automatically in production builds (`next.config.ts`). If you embed new third-party content, update the CSP there.
- `/admin` and `/booking/manage` are `noindex`; `robots.txt` blocks `/admin`.
- Staff passwords use scrypt; sessions are DB-backed with 5-failure lockout (15 min) and per-IP rate limits. **There is no MFA yet**: use long unique passwords until it is added.

## 5. Creating the first admin account

Run once against the production database (use a direct connection string; password min length is enforced by the script):
```bash
ADMIN_PASSWORD='a-long-unique-passphrase' DATABASE_URL="postgres://…" \
  npx tsx scripts/create-admin.ts you@clinic.example "Full Name"
```
Then sign in at `/admin/login` and:
1. **Staff →** create the clinic administrator, receptionist(s) and dentist(s) with their own emails and passwords (roles: Super Admin, Clinic Administrator, Receptionist, Dentist). One account per person; never share logins.
2. **Settings → Dentists:** add each dentist, link them to their staff login (so they see only their own appointments, with phone/email/notes hidden), set weekly availability.
3. **Settings → Hours / Services / Rules / Holidays:** replace the placeholder 30-minute durations, confirm opening hours (including Sunday), booking notice/lead rules and public holidays.
4. **Settings → Notifications:** confirm the clinic alert email.
5. Remove or disable any account you no longer need; deactivate staff the day they leave. The audit log (Admin → Audit) records who did what.

Lost-password recovery: another Super Admin resets it under Staff; if none can, re-run `create-admin` with a new email.

## 6. Backups and recovery

Patient contact details are personal data. Treat backups as seriously as the database.
- **Turn on the provider's automatic backups / point-in-time recovery** (check what your plan includes and for how long).
- **Add your own off-provider copy** at least daily:
  ```bash
  pg_dump --format=custom --no-owner "$DATABASE_URL" | gpg --encrypt -r <key-id> > namdental-$(date +%F).dump.gpg
  ```
  Store it somewhere other than the database host (e.g. a private object-storage bucket with access limited to 1–2 people). Keep e.g. 30 daily + 12 monthly copies; the retention period for patient data must follow professional legal advice.
- **Test a restore** into a scratch database before go-live and then quarterly: `pg_restore --no-owner -d <scratch-url> file.dump`, then open the app against it. A backup that has never been restored is unproven.
- Before every migration or risky change, take a manual dump.
- Application code lives in Git; secrets live in your host's env settings and in a password manager. Record where each is kept.

## 7. Maintenance

| When | Task |
|---|---|
| Daily (first weeks) | Admin → Notifications: look for `failed` emails and retry; check new bookings are being confirmed |
| Weekly | Skim the audit log for unexpected actions; confirm the cron is still running (on a daily schedule, failed emails wait for the next run or a manual retry) |
| Monthly | `npm audit`; update dependencies in a branch, run `npm test` and `npm run build`, deploy; confirm a backup restores |
| Quarterly | Review staff accounts and roles; rotate `CRON_SECRET` and the Resend key (rotating `APP_SECRET` breaks existing manage links); restore test |
| Yearly | Renew domain; review privacy notice, retention, hours, services and prices with the clinic |

Housekeeping notes: expired sessions and old rate-limit rows are small but unbounded; if the database ever grows, delete `sessions` past expiry and old `rate_limits` rows. Monitor uptime with a free external pinger on `/` and alert to the clinic's email. Application logs are on the host (Vercel → Logs); they intentionally exclude passwords, tokens and booking notes.

Rolling back: redeploy the previous Vercel deployment (or `git checkout <tag>` on a VPS). If a migration was applied, restore from the pre-migration dump only if the old code cannot run on the new schema.

## 8. Go-live checklist

- [ ] Production `DATABASE_URL`, `APP_SECRET`, `CRON_SECRET`, `NEXT_PUBLIC_SITE_URL` set; migrations + seed run; dev seed **not** run
- [ ] First super admin created; dev/example accounts absent (`SELECT email FROM staff;`)
- [ ] Resend domain verified; send a real test booking, confirm the patient email and clinic alert arrive
- [ ] Cron firing (Notifications page shows items moving from queued to sent)
- [ ] Clinic details verified by the clinic: hours (incl. Sunday), phones, address, services, durations, team qualifications/bio. Edit `src/content/*.ts` (public pages) and Admin → Settings (booking) and redeploy
- [ ] Privacy notice reviewed by a qualified professional; consent wording approved
- [ ] Photo permissions: the clinic confirms it may publish photos of patients/staff; `/photo-credits` is correct
- [ ] Google Maps embed checked in a real browser on the live domain
- [ ] HTTPS works, security headers present (`curl -sI https://your-domain | grep -i -E "strict|content-security"`)
- [ ] Backup taken **and restored once** into a scratch database
- [ ] Staff trained: booking for a patient, rescheduling, cancelling, handling "cancel request" from the manage page

## 9. Known limitations at launch
No staff MFA; public content (services text, team bios, FAQ, clinic details, photos) is edited in code, not in the admin; WhatsApp is a non-sending stub; real email delivery and the Maps embed were not verifiable in the build sandbox; no load testing or real-device/screen-reader testing was done. See `docs/TESTING.md`.
