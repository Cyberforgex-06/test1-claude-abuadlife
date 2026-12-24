# ABUAD LIFE

**Chase the grades. Make the memories. Finding the balance? That's the game.**

An independent, fictional campus life simulator by **CyberForgeX**, inspired by The Sims and Lagos Life.
Not affiliated with Afe Babalola University. All game money is virtual.

## What's in this version (foundation milestone)

- Accounts: sign-up with gender, date of birth and guardian agreement for 16–17-year-olds, email verification
  (on-screen "test campus" codes until an email provider is set), login, 7-day sessions, rate limiting.
- Character creation: 2D avatar builder (12 skin tones, Nigerian hairstyles, outfits, extras), department and level
  (levels depend on the department), study history for players above 100 level.
- Resumption Day questionnaire → Nepo Baby / Steady Middle / LAPO Baby background (~25 / 50 / 25 split, plus "Surprise me").
- Admission letter with automatic hostel and room allocation by gender and background (real room types and session fees).
- Real-world time: the game clock is West Africa Time, lectures run 8 am–5 pm Monday–Friday, real seasons.
- Sims-style needs (hunger, energy, hygiene, bladder, fun, social, stress) that change in real time, gently while you're away.
- **3D campus** (Three.js) built from the real campus map pins in the Harmattan Afternoon style: peach blocks with maroon
  pilasters and terracotta roofs, glass fronts, White Rock, the amphitheatre, roads, trees, students walking around, and
  sunlight that follows real West Africa Time (windows light up at night). Drag to rotate, pinch to zoom, tap a building.
- 2D map mode (lite mode) for weak phones, switchable any time; the 3D engine only downloads when 3D is used.
- Walk between places, eat Nigerian food at cafeterias, attend class, study, nap, bathe, sleep in your hostel, work out.
- Server-validated wallet ledger (balance can never go negative) and a weekly job that pays allowances every Monday at
  8 am WAT and takes LAPO loan repayments from week 3 – safe to run twice.
- In-game phone: wallet history, profile, download my data, delete account.
- Terms of Use, Privacy Policy (Nigeria Data Protection Act 2023) and Community Guidelines.
- PWA: installable, app icons, link previews for WhatsApp/X.

## Tech

| Part | Technology |
|---|---|
| Client | Vite + TypeScript (no framework), Three.js 3D campus, Canvas 2D lite map |
| API | Vercel Functions (Node.js) in `api/`, region `fra1` (Frankfurt) |
| Database | Neon serverless Postgres (Frankfurt), `@neondatabase/serverless` |
| Jobs | Vercel Cron: `api/cron/weekly.ts`, Mondays 07:00 UTC |
| Tests | Vitest + PGlite (real Postgres in WebAssembly) |

```
api/          Vercel functions (rpc, health, cron)
server/       Game server: handlers, game simulation, wallet, auth, jobs, migrations
shared/       Game data and rules used by both client and server
src/          Game client
public/       Legal pages, icons, manifest, service worker
tests/        Server and rules tests
scripts/      SQL printer and a local end-to-end server
```

## Run locally

```bash
npm install
npm test             # 15 tests: sign-up, allocation, wallet, allowance, deletion, rate limits, rules
npm run typecheck
npm run build
npx vite-node scripts/local-server.ts   # full game on http://localhost:4173 with an in-memory database
```

## Deploy

See [DEPLOYMENT.md](DEPLOYMENT.md).

## Still to come

Avatar Creator in 3D, CyberForgeX admin dashboard, academics and CGPA, jobs and businesses, chat and the meeting system,
events, the 3D campus and the Higgsfield trailer – see the master prompt's build plan.
