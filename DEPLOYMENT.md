# Deploying ABUAD LIFE

## Already set up

| Service | Name | Notes |
|---|---|---|
| Neon | project `abuad-life-rebuild` (`winter-grass-06789621`), region `aws-eu-central-1` (Frankfurt) | Schema `001_init` and seed data applied |
| Vercel | project `abuad-life` in team `emmanuelatitebi06-1234` | Functions in `fra1`; env vars set |

Environment variables on Vercel (production + preview): `DATABASE_URL`, `SESSION_SECRET`, `CRON_SECRET`, `APP_VERSION`.
See `.env.example` for what each one is. Never commit real values.

## Deploying updates

1. Push to the `main` branch of the GitHub repo connected to the Vercel project.
2. Vercel builds (`npm run build`) and deploys automatically. Pull requests get preview links.
3. Check `https://<your-domain>/api/health` – it shows `database: ready`, the version and the commit.

## Database changes

1. Add a new file in `server/migrations/`, e.g. `002_something.sql`. Never edit an applied migration.
2. Run it on Neon (SQL Editor in the Neon console, or `npm run db:sql` to print all statements) and insert its id into
   `schema_migrations`.
3. Seed statements are idempotent and safe to re-run after changing `shared/data.ts`.

## Switching on real verification emails

1. Create an account with an email provider (the code supports Resend) and verify your own domain (SPF, DKIM, DMARC).
2. Add `RESEND_API_KEY` and `EMAIL_FROM` (e.g. `ABUAD LIFE <no-reply@yourdomain.com>`) to Vercel and redeploy.
3. Test campus mode turns off automatically, and codes are emailed instead of shown on screen.
4. Update the Privacy Policy's provider list and contact email (`public/privacy.html`).

## Weekly allowance job

Vercel Cron calls `/api/cron/weekly` every Monday at 07:00 UTC (08:00 WAT). To run it by hand (safe – it never pays twice
in a week):

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://<your-domain>/api/cron/weekly
```

## Backups

Neon keeps a 6-hour restore window on the free plan. To restore: Neon console → Branches → Restore → pick a time, or create
a branch from a point in time and point `DATABASE_URL` at it.

## Before launch

- Replace the placeholder privacy contact email in `public/terms.html`, `public/privacy.html` and
  `public/community-guidelines.html`.
- Switch on real emails.
- Confirm the provisional hostel locations (`provisional: true` in `shared/data.ts`).
- Have a lawyer review the legal pages (minors, data protection, use of the university's name).
