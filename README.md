# NITOR (v2.0)

Strength log.

A personal training log: fast workout logging, deterministic progression
recommendations, analytics, Apple Notes import, and full data export. It
replaces Apple Notes. NITOR is Latin for "I push against" (said *NEE-tor*);
the brand lives in [docs/brand/](./docs/brand/README.md).

- [ARCHITECTURE.md](./ARCHITECTURE.md) — design decisions, import/export
  formats, visual system, performance numbers, known limitations.
- [DEPLOYMENT.md](./DEPLOYMENT.md) — Vercel + Neon + Resend runbook,
  shipping a release, installing on iPhone.
- [RETROSPECTIVE.md](./RETROSPECTIVE.md) — honest V1.0 lessons.

The repository, the npm package and the Vercel project keep the original
name `workout-tracker`, as does the id inside export archives (so every
backup still restores).

## Setup

```bash
cp .env.example .env   # if .env doesn't exist; point it at a Neon dev branch
npm install            # also runs prisma generate
npm run db:migrate     # create/update the database schema
npm run db:seed        # owner user + curated exercise library
npm run dev            # http://localhost:3000
```

Optional: `npm run db:sample` generates 16 weeks of deterministic history for
exploring analytics; remove it via `db:sample:remove` or the Import page.

## Scripts

| Script                 | What it does                                        |
| ---------------------- | --------------------------------------------------- |
| `npm run dev`          | Start the dev server                                |
| `npm run build`        | Production build                                    |
| `npm test`             | Run unit tests (Vitest)                             |
| `npm run db:migrate`   | Apply/create Prisma migrations                      |
| `npm run db:seed`      | Seed user + exercise library (idempotent)           |
| `npm run db:sample`    | Generate reversible sample history (`:remove` undoes) |
| `npm run db:check`     | Full data-integrity audit incl. PR replay diff      |
| `npm run db:restore`   | Restore a JSON export archive into a database       |
| `npm run db:studio`    | Browse the database in Prisma Studio                |

App icons, splash screens and the favicon are generated, not drawn by
hand: `npx tsx scripts/generate-icons.ts`.

## Your data

- **Import**: paste Apple Notes text on the Import page — preview, correct,
  commit. Every import is a batch and can be undone from the same page.
- **Export**: Settings → JSON archive (`nitor-export-YYYYMMDD.json`:
  complete, re-importable, includes an integrity report) or sets CSV
  (`nitor-sets-YYYYMMDD.csv`). Also at `/api/export/json` and
  `/api/export/csv`. Archives from 1.x (`workout-tracker-export-…`) are the
  same format and restore the same way.

## Testing

`npm test` — unit tests over the analytics, recommendation, PR, prefill,
time-zone and import-parser cores, plus the brand guards (contrast, no
stray colours). New parser edge cases go into
`src/lib/import/parser-regressions.test.ts` with the snippet that caused
them.

## Deployment

Vercel + Neon (Postgres) + Resend for the sign-in email; the full runbook,
including how to ship a release and reinstall the Home Screen app, is in
[DEPLOYMENT.md](./DEPLOYMENT.md).
