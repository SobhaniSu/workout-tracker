# Workout Tracker (v1.0)

Personal training operating system — fast workout logging, deterministic
progression recommendations, analytics, Apple Notes import, and full data
export. Replaces Apple Notes.

- [ARCHITECTURE.md](./ARCHITECTURE.md) — design decisions, import/export
  formats, performance numbers, known limitations, roadmap.
- [RETROSPECTIVE.md](./RETROSPECTIVE.md) — honest V1.0 lessons.

## Setup

```bash
cp .env.example .env   # if .env doesn't exist
npm install            # also runs prisma generate
npm run db:migrate     # create/update the local SQLite database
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
| `npm run db:studio`    | Browse the database in Prisma Studio                |

## Your data

- **Import**: paste Apple Notes text on the Import page — preview, correct,
  commit. Every import is a batch and can be undone from the same page.
- **Export**: Settings → JSON archive (complete, re-importable, includes an
  integrity report) or sets CSV. Also at `/api/export/json` and
  `/api/export/csv`.
- Everything lives locally in `prisma/dev.db` — copy that file for a raw
  backup.

## Testing

`npm test` — 104 unit tests over the analytics, recommendation, PR, prefill,
and import-parser cores. New parser edge cases go into
`src/lib/import/parser-regressions.test.ts` with the snippet that caused
them.

## Deployment (when the time comes)

Swap the datasource provider to `postgresql`, set `DATABASE_URL`, reset the
migration history, and re-import from a JSON export — full steps in
ARCHITECTURE.md ("Migrating to PostgreSQL"). Node ≥ 20.19 unlocks the
Prisma 7 / Vitest 4 upgrades (see "Known environment constraints").
