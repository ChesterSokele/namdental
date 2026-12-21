# NAM Dental Clinic

Website and appointment platform for Dental.nam (Windhoek, Namibia). See `docs/PHASE-1-PLAN.md`.

## Status
- Phase 1 (plan): done
- Phase 2 (public site): done — Next.js 16, Tailwind 4, Motion, Radix accordion
- Phase 3 (backend): done — Postgres schema, booking engine, public booking wizard, patient manage-link, staff login
- Phase 4 (admin dashboard, appointments list + day/week/month calendar, patient CRM, staff, settings, audit log): done
- Phase 5 (notifications): done — outbox dispatcher, Resend email channel, retries, admin view, WhatsApp scaffold (inactive). Email needs your Resend keys; see `docs/NOTIFICATIONS.md`. Not live-tested against Resend.
- Phase 6 (testing & hardening): done — 102 automated tests + ~100 browser checks, CSP/HSTS, accessibility and responsive fixes; see `docs/TESTING.md`
- Phase 7 (deployment docs): done, see `docs/DEPLOYMENT.md`

## Develop
```bash
npm install
npm run dev        # http://localhost:3000
npm run typecheck
npm run build
```

## Editing content
Clinic details, services, FAQ and team live in `src/content/*`. All clinic facts are **unverified** until the clinic confirms them. Photos: put files in `public/` and set the `image` / `photo` field; until then a labelled placeholder is shown. The official logo has not been supplied; the nav currently shows the clinic name as text.

## Notes
- Fonts use a system stack (Google Fonts is unreachable from the build sandbox); swap in `next/font` when deploying.
- `/book` currently points to phone and WhatsApp; the live booking wizard arrives in Phase 3.

## Local database (Phase 3)
```bash
./scripts/setup-local-db.sh      # once: creates local roles + databases (needs PostgreSQL 16, run as root)
cp .env.example .env             # then set APP_SECRET
npm run db:migrate && npm run db:seed && npm run db:seed:dev
npm test                         # unit + integration (uses namdental_test DB)
```
Dev staff login (FICTIONAL, dev only): `admin@example.test` / `DevPassword123!`.
Production admin: `ADMIN_PASSWORD=... npx tsx --env-file=.env scripts/create-admin.ts you@clinic.com "Full Name"`.

## Technical decisions / deviations from the Phase 1 plan
- **`pg` + plain SQL migrations instead of Drizzle**: the key safeguards (exclusion constraint, RLS, append-only audit) are hand-written SQL anyway; fewer moving parts. Migrations are portable to Supabase (`db/migrations`).
- **Own staff auth (scrypt passwords, DB-backed sessions, lockout, rate limit) instead of Supabase Auth**: required for local Postgres. MFA is NOT implemented yet; add before go-live (or switch to Supabase Auth).
- **Double-booking**: Postgres `EXCLUDE USING gist` on (dentist, time range) for pending/confirmed appointments; verified by concurrent-insert test.
- **Service durations are 30-min placeholders**; opening hours seeded from unverified listings. Both are for the clinic to configure (admin settings UI arrives in Phase 4).
- **RLS**: enabled on all tables; `anon`/`authenticated` have no grants. The browser never connects to the database; only server code does, with `DATABASE_URL`.

## Admin area (`/admin`)
| Section | Who |
|---|---|
| Overview, Appointments, Calendar | all roles (dentists: own appointments only, patient contact details hidden) |
| Patients (search, profiles, manual registration, book for patient, notes) | receptionist, clinic admin, super admin |
| Staff (add, role, deactivate, password reset) | clinic admin, super admin (only super admins manage super admins) |
| Settings (hours, services, dentists + availability, booking rules, holidays/time off, notifications) | clinic admin, super admin |
| Audit log | clinic admin, super admin |

Authorization lives in `src/server/auth/permissions.ts` and is enforced server-side on every page and server action. Viewing a patient profile is written to the audit log.

Known gaps: public clinic details are still edited in `src/content/clinic.ts` (no admin editor yet); no MFA.
