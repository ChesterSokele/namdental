# Testing

## Automated (102 tests, ~10 s)
```bash
./scripts/setup-local-db.sh            # once
pg_ctlcluster 16 main start            # if Postgres is not running
npm run db:migrate -- postgres://namdental:namdental_dev@localhost:5432/namdental_test   # or run scripts/migrate.ts with the test URL
npm test
```
| Area | File | What is proven |
|---|---|---|
| Slot engine, time zone | `tests/unit/slots.test.ts` | hours intersection, duration, lead time, holidays, UTC+2 |
| Booking, conflicts | `integration/booking.test.ts` | one winner among 8 concurrent bookings, DB constraint holds when app logic is bypassed, "any dentist", cancel frees slot, status rules, reschedule, patient token, RLS denies anon, append-only audit |
| Admin data | `integration/admin.test.ts` | role matrix, dentist sees only own rows with contact details masked, search/filters (SQL-injection safe), CRM, staff rules |
| Auth | `integration/auth.test.ts` | hashing, lockout, rate limit, generic errors, expiry, logout, deactivation, guards |
| Server actions | `integration/actions.test.ts` | anonymous and forged requests change nothing, dentist cannot confirm/cancel or touch another dentist's booking, clinic admin cannot create super admins, invalid settings rejected, open redirects blocked |
| Public API | `integration/api.test.ts` | validation (10 cases), CSRF origin check, honeypot, 409 on taken slot, rate limits, availability leaks no patient data, DB outage gives a friendly 500 without internals |
| Notifications | `integration/notifications.test.ts` | sent only on provider acceptance, retries/backoff, not-configured stays queued, preferences, no double send, HTML escaping, Resend error classes (mocked), cron auth |

## Browser (accessibility, responsive, motion, keyboard)
```bash
npm run build && npx next start -p 3100 &
npm run db:seed:dev
NODE_PATH=$(npm root -g) node tests/e2e/browser.cjs      # needs Playwright installed
```
Checks ~100 things: axe-core (WCAG 2.2 AA + best practice) on every public page, each booking-wizard step and every admin page; no horizontal overflow at 320/375/768/1024/1440 px; reduced-motion behaviour; skip link, mobile menu and FAQ by keyboard; noindex on private pages; robots/sitemap; no console errors.

## Measured (production build, local)
LCP ~0.13 s, CLS 0.000 on the home page; the logo is served as ~5 KB WebP (417 KB source). `npm audit`: 0 vulnerabilities. Lighthouse/field data should be re-measured on the deployed site.

## Not covered / manual
- Real Resend delivery (mocked only), Google Maps embed rendering (sandbox could not reach Google), real phones/devices, screen-reader testing with NVDA/VoiceOver, load testing, backup/restore drill.
- CSP allows inline scripts (needed by Next.js without nonces); a nonce-based CSP is a possible hardening step.
