# NAM Dental Clinic

Website and appointment platform for Dental.nam (Windhoek, Namibia). See `docs/PHASE-1-PLAN.md`.

## Status
- Phase 1 (plan): done
- Phase 2 (public site): done — Next.js 16, Tailwind 4, Motion, Radix accordion
- Phase 3+ (database, booking, admin): pending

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
