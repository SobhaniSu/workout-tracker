# Architecture

NITOR, a personal strength log (called Workout Tracker until 2.0; the repo,
npm package and export archive id keep that name). Single user today,
structured so cloud sync / multi-user later is additive, not a rewrite.

## Stack

- **Next.js** (App Router, Server Components + Server Actions), TypeScript
- **Tailwind CSS v4** (CSS-first config, design tokens in `globals.css`)
- **Prisma 6 + SQLite** in development, PostgreSQL-ready (see below)
- **Recharts** (charts), **Motion** (animations), **Lucide** (icons)
- **Vitest** (unit tests), **Zod** (validation)

## Layers

```
Route / Server Component        renders; owns no logic
        ↓
Server Action (src/server/actions)   thin: Zod-validate input → call service
        ↓
Service (src/server/services)        all business logic; pure TS, unit-tested
        ↓
Prisma (src/lib/prisma.ts)           data access
```

Rule of thumb: **`app/` renders, `server/` thinks, `lib/` calculates,
`components/` displays.** A future REST API or native app calls the same
services — nothing is trapped inside React.

## Data model decisions

- **Enums everywhere values are fixed** (`MuscleGroup`, `SetType`,
  `EquipmentType`, …). On SQLite, Prisma stores enums as `TEXT` and enforces
  them in the generated client (full type-safety and autocomplete). On
  PostgreSQL they become native `ENUM` types — no schema change needed.
- **`WorkoutSet` is the atomic unit.** One row per set with a `SetType`
  (warm-up / working / drop set). Volume analytics, PR detection, and
  progression charts all derive from set rows. Supersets = shared
  `supersetGroup` integer on `WorkoutExercise`.
- **`ExerciseAlias`** maps alternative names ("Flat Bench Press") to one
  canonical exercise. Powers search and the Apple Notes importer. `alias` is
  globally unique so lookups are deterministic.
- **Soft deletes (`deletedAt`)** on user-authored aggregates worth recovering:
  `Workout`, `Template`, `Exercise` (doubles as "archive"), `ProgressPhoto`
  (irreplaceable). Everything else hard-deletes: child rows (sets, aliases,
  muscle mappings) live and die with their parent via cascade; `BodyMetric`
  deletion is almost always a typo correction; `PersonalRecord` is recomputed.
  **Every service query on soft-deletable models must filter
  `deletedAt: null`.** Note: `Exercise.name` stays `@unique` including
  archived rows — creating a name that collides with an archived exercise
  should offer "restore" instead (good importer behavior).
- **Goals** are one table with typed columns, not JSON. `GoalType` selects the
  tracking source (exercise PRs, body metrics, or manual milestone);
  `startValue` is snapshotted at creation so progress % works for both
  directions ("lose 8 kg" needs a baseline). Progress is always **derived at
  read time**; only the completion event (`status`, `completedAt`) persists.
- **Derived data is never stored.** Streaks, volumes, trends, and AI insights
  are computed in services on demand. Two deliberate exceptions:
  `PersonalRecord` (a historical fact worth preserving and celebrating) and
  goal completion events.

## Post-save pipeline

Saving a workout triggers a service-level pipeline (not DB triggers — keep
logic in one debuggable place):

```
saveWorkout() → recompute PRs for affected exercises → check goal completion
```

## Future: summary / materialized analytics tables

**Not implemented — measured need only.** At personal scale, live aggregate
queries are milliseconds. If analytics ever get slow:

1. Add summary models (e.g. `ExerciseDailySummary`, `UserDailySummary`) to the
   schema.
2. Populate them in the same post-save pipeline that recomputes PRs
   (write-path projection — no cron, no drift).
3. Analytics services switch data source behind the same function signatures;
   pages and charts don't change.

## Migrating to PostgreSQL

1. Change `datasource db` provider to `"postgresql"` and set `DATABASE_URL`.
2. Delete `prisma/migrations/` and run `prisma migrate dev --name init`
   (migration history is provider-specific; the schema itself is portable).
3. Enums become native `ENUM` types automatically. Export/import data (JSON
   export exists for this).

## Known environment constraints

- **Node 20.10** on the dev machine → pinned **Prisma 6** (Prisma 7 requires
  Node ≥ 20.19) and **Vitest 3** (Vitest 4 needs `util.styleText`, Node ≥ 20.12).
  Upgrade path: update Node to ≥ 22 LTS, then
  `npm i -D prisma@latest vitest@latest && npm i @prisma/client@latest` and
  follow the Prisma 7 migration guide (new client generator + driver adapters).
- Next.js 16 without Cache Components: DB-backed pages declare
  `export const dynamic = "force-dynamic"` so they are never prerendered with
  stale build-time data.

## Active workout: client architecture

The logging screen (`components/workout/`) is one client island:

- `workout-reducer.ts` — pure optimistic state. Every tap updates the UI
  immediately; the reducer also owns auto-advance,
  `lastFinishedEntryId` (the exercise auto-advance just left), and the
  `touchedSetIds` set that guards value propagation. Tested.
- Two views of that one state (v1.6), switched by a header button:
  **focus** (`exercise-focus.tsx`, the default while training) — one
  exercise, the next set in big weight / reps cards (thumb-sized − / +,
  tap the number to type), "Last … · aim …", the exercise's set rows, and
  one button in the thumb zone that does what's next: log the set, go to
  the next exercise with sets left, or finish. A "Dip done · +2 reps"
  line confirms the exercise just finished. No rest timer (removed in
  v1.7 — the user doesn't rest by the clock).
  **List** (`workout-overview.tsx`, the default when editing a finished
  workout) — every exercise as a row (done with change vs last time,
  current, planned with its aim); a row opens it in focus. The rules
  (next set, set names, the button's action, labels) live in
  `lib/logger-view.ts`, tested. Set rows show their own steppers only when
  tapped to edit.
- `use-mutation-queue.ts` — persistence. One server action in flight at a
  time, in tap order (no races); same-key tasks coalesce (stepper spam →
  one write); optimistic temp ids resolve to real ids at execution time;
  failures halt the queue in an explicit error state with retry; `drain()`
  guarantees everything is persisted before finishing.
- Server actions never `revalidatePath`: all data pages are `force-dynamic`,
  and revalidating re-renders `/workouts/active` mid-action, firing its
  redirect before the client can show the finish summary.
- After a server action, navigate with `router.push()` alone — never chain
  `router.refresh()`. The refresh races the in-flight push and can swallow
  the navigation entirely; dynamic pages refetch on every visit anyway
  (`staleTimes.dynamic` is 0).

## Analytics architecture

One spine: the per-exercise **session series** (completed sets grouped per
workout). Everything derives from it through pure, tested modules in
`lib/analytics/`:

```
services/analytics.ts        fetch only — sessions, records, 90-day window
        ↓
lib/analytics/
  session-metrics.ts         per-session volume / top set / e1RM / reps
  time-buckets.ts            range filter + session/week/month bucketing
  exercise-stats.ts          lifetime statistics
  progress.ts                windowed trend, plateau, inactivity, volume swings
  recommendation.ts          double-progression rules (future AI wraps this)
        ↓
components/charts + exercise pages   render only
```

Key decisions:
- **The full series ships to the client once**; range switching re-runs the
  same lib functions in the browser — instant, no round-trips, one code path.
- **Two curated charts**, not seven: Strength (top set + e1RM, one kg axis)
  and an adaptive Volume chart (sessions → weeks → months by range, with a
  volume/sets/reps metric switch). The strength pair (`--color-chart-1`
  chart bronze, `--color-chart-2` teal) passes the dataviz validator on
  basalt and tufa (CVD ΔE 10.2, normal 19.2); the estimated 1RM is also
  dashed. Volume bars are neutral with only the latest bar in bronze.
- **Insights are windowed comparisons** (best of last 28 days vs the 28
  before) — one explainable mechanism for improving/declining/plateau, plus
  inactivity and volume-swing rules. Thresholds are exported constants.
- **PR baselines**: the first record of each type is stored with
  `isBaseline: true` and never celebrated or counted as "broken".
- Dashboard insights come from **one 90-day query** processed in memory;
  priority PR > improvement > neglect > balance > consistency, capped at 3.
- The timeline renders a **union of event kinds** (workout today; body
  metrics, photos, goals later) grouped by month — new kinds are new cases,
  not a redesign. Since v1.3 it loads **4 whole months per page** (in the
  user's zone) and "Show earlier months" fetches the next page via
  `server/actions/timeline.ts`; the cursor is the start of the oldest
  loaded month, so a month is never split across pages.
- `prisma/dev-data.ts` (`npm run db:sample` / `db:sample:remove`) generates
  16 weeks of deterministic, tagged sample history for development.

## Planning: recommendation-driven prefill

Planned workouts are a two-stage pipeline, and the recommendation engine is
the single source of truth for loads:

```
buildPlannedSets (structure: mirror last session)
        ↓
applyRecommendationToPlan (values: engine target on top-weight sets;
                           back-offs and warm-ups untouched)
```

Applies to every entry point: adding an exercise, repeating a workout
(structure from the source, values from the engine), and templates. The
logger shows the target ("aim") on each exercise, with the engine's reason below it while sets are left; the
finish summary shows next-session targets. Trade-off (documented): a deload
target can land below existing back-off sets — back-offs deliberately keep
their own values.

## Templates

Templates own **structure and rep scheme**; loads default to `Auto`
(`targetWeightKg` null → engine-driven), so a template never freezes
progression. Explicit weight targets override the engine. `archivedAt` hides
a template from the start sheet without deleting it. Saving/updating a
template from a workout copies structure + actual reps, weights stay Auto.

## Import pipeline

```
lib/import/notes-parser.ts   text → ParsedWorkout[] (pure state machine)
lib/import/matching.ts       raw names → exercise ids via names+aliases;
                             fuzzy pass only ever *suggests*
lib/import/validation.ts     plausibility checks + duplicate detection
services/import.ts           prepareImport (preview) / commitImport (writes)
```

Parser assumptions (also in the parser header): day-first dates with German
and English month names and optional weekday prefixes; missing years
inferred, never future; decimal commas only for plate fractions ("82,5" is a
weight, "8,8,7" a reps list); `AxB` is sets×reps when A ≤ 6 else
weight×reps (low-confidence flagged in the gray zone); `w:`/`warmup`
prefixes mark warm-ups; unreadable lines are isolated and reported, never
guessed. Supported set shapes: `80x8 80x8`, `3x8 @ 80kg`, `80 kg 3x8`,
`3x8 80kg`, `80 kg 8/8/7`, `8,8,7 mit 80`, `12/10/8`, inline
`Bench 80x8 80x8`, and (from real notes, 1.1.2) `Bankdrücken 100kg 3*10`,
`100 kg 12` (one set) and `100 kg 101010` (per-set reps written joined:
10, 10, 10; ambiguous runs like `1212` resolve to the most plausible split
and are flagged for review). Every workout starts with a date line; the
preview explains this when it finds none.

From the first real notes chunk (1.1.3, verbatim fixture in
`parser-regressions.test.ts`):
- **Date + title on one line**: `11.11.23Push`, `13.11.23 Beine` (dotted
  date, then a digit-free title that becomes the workout name).
- **Weight-then-work groups**: `90kg*6*2 100kg*3*2` = weight × reps × sets
  per group; `140kg 3*5,33` = weight, then sets × *average* reps. Averages
  become per-set reps with the exact total and higher sets first
  (`3*6,33` → 19 reps → 7, 6, 6). Bodyweight: `3*10,66`.
- `Name 32kg` (weight, no reps) is reported as a skipped issue, not as an
  unreadable line.

From the rest of the history (1.1.4): joined per-set reps work in every
shape, not only after a weight. `3*655` = 6, 5, 5 (with a set count the
run must cut into exactly that many sets), `120kg*555` = 3 × 5 at 120 kg.
All shapes share one reps reader (`readReps`): ≤ 60 is a rep count, a
longer run is joined reps, an otherwise unexplained value up to 200 is
kept but flagged, and a unique split with atypical values (`3*1210` → 1,
2, 10) is flagged as a likely typo. `lib/import/limits.ts` holds the
bounds the commit validates (reps 1–200, weight ≤ 1000 kg); the parser
applies the same bounds, so a line it can't fit is listed as unreadable in
the preview instead of failing the whole commit. If the commit's
validation ever does fail, the message names the workout date, exercise
and set; it runs before any write, so nothing is saved.

From travel notes (1.1.5, verbatim fixture):
- **Location on the date line**: `28.04.24 Push Kyoto` → name "Push",
  location "Kyoto" (`lib/import/workout-title.ts`). The name is the leading
  run of training vocabulary (splits, body parts, German and English,
  joined by `&`/`und`/…); the rest is the location (`@`/`in`/`bei`
  prefixes dropped). No recognized leading word → the whole text stays the
  name, never cut unexpectedly. `Workout.location` (nullable) is shown in
  the import preview, timeline, workout list and workout page, where it
  can be added/edited/removed; it is in the JSON/CSV exports and restored.
- **Reps after each weight**: `26kg 66 16kg 8` (a weight applies until
  the next one), `45kg10` (weight and reps written together), bare runs
  without weight (`Dips 1413`, `10 10`) as bodyweight/unrecorded.
- **Pounds**: `150lbs` → 68 kg (stored in kg, to 0.1 kg).
- **Joined-reps confidence**: when several splits exist but only one looks
  like real sets (3–20 reps each: `10128` → 10, 12, 8), it is taken
  without a flag. A lone 21–60 without a set count (`100kg*32`) is read as
  joined (3, 2) and flagged, since it might be one long set.
- **Duration on the date line** (1.1.6): `14.03.26 Pull  83min` →
  `durationMin` 83, removed before the name/location split. Also `83 Min.`,
  `1h`, `1h 20min`; hours are matched before minutes. Only standalone
  tokens count, so dates and titles are never cut. Imported durations show
  wherever logged ones do (timeline, workout list, workout page).
- **Per-side weights** (1.1.6): `70kg ps 1199` (also `pro Seite`, `per
  side`) keeps 70 kg as written, by the user's choice, and the workout's
  exercise gets the note "per side".
- **Suggestions**: word similarity is plural-insensitive (Dice), and
  grip/equipment words don't count against containment, so "Close Grip Lat
  Pulldowns" suggests Lat Pulldown, not Close-Grip Bench Press.

**Name mapping**: the preview groups exercises by normalized name, so each
distinct name is matched once for the whole import. Mappings of
unrecognized names to library exercises are saved as `ExerciseAlias` rows
on commit (opt-out checkbox, `lib/import/aliases.ts`), so the importer
learns the user's vocabulary.

**Bilingual matching** (notes mix German and English): exact matching
tolerates case, punctuation, umlaut spellings (ü = ue), spacing/hyphens
("Tbar Row" = "T-Bar Row") and English plurals ("Chin Ups" = Chin-Up).
`lib/exercise-synonyms.ts` adds built-in German names for library
exercises: unambiguous terms only (Bankdrücken, Kniebeuge, Seitheben…),
because a recognized name imports without review. They are code, not
data, so no migration is needed. They are also searchable in the picker
and library. Precedence on collisions: exercise names, then stored (incl.
learned) aliases, then built-in synonyms, so a user's own mapping always
wins. Fuzzy suggestions down-weight containment when the longer name has
extra words ("Reverse Butterfly" no longer suggests Pec Deck).

The service worker registers in production only. In development, script
chunks keep stable URLs, so its cache-first strategy would serve stale code;
development builds unregister any leftover worker.

Nothing is written at preview time. Commit takes an explicitly confirmed
payload (per-exercise resolution: existing / create / skip; duplicates only
with `force`), creates completed workouts tagged "Imported from Apple
Notes", and replays PR history once at the end. The matching/validation
stages are parser-agnostic — a future CSV importer only adds a new parser.

## Interaction philosophy

- **Prediction over entry.** Sessions materialize fully prefilled from
  history; the dominant action is confirming, not typing. One tap logs a set.
- **No keyboard unless asked.** Steppers (±2.5 kg / ±1 rep) cover the common
  case; tapping a number opens direct entry.
- **Nothing blocks, nothing is lost.** Every change persists
  immediately; reload/resume always works.
- **Calm motion: nothing bounces.** One ease-out curve (`lib/motion.ts`,
  `--ease-nitor`), 160–200 ms for UI, ~400 ms only for ceremony; no springs.
  `MotionConfig` in `components/providers.tsx` makes that tween the default
  and honours `prefers-reduced-motion`. Feedback that already happened
  (a logged set's check) doesn't replay when a row remounts.
- **Destructive actions confirm in-app** (`ConfirmSheet`), never via
  `window.confirm`.

## Coding conventions

- Components: server by default; `"use client"` only where state or browser
  APIs demand it. Client pages receive serializable DTOs (`src/types/`),
  never Prisma models — dates cross as ISO strings.
- Shared logic lives in `lib/` as pure functions with unit tests
  (`formulas`, `pr-engine`, `prefill-core`, `streak`, `dates`,
  `exercise-search`); services in `server/services/` do I/O and delegate
  decisions to `lib/`.
- UI primitives in `components/ui/` (Button, Card, Badge, Sheet, Menu,
  ConfirmSheet, EmptyState, Skeleton…); feature components compose them.
  Radii: `rounded-card` (cards/sheets), `rounded-field` (controls),
  `rounded-lg`/`rounded-xl` for rows and menus.
- Soft-deletable models are always queried with `deletedAt: null`;
  analytics/PRs additionally require `completedAt: { not: null }`.
- Every mutation goes through a Zod-validated server action returning
  `ActionResult<T>` — clients never parse thrown errors.

## Time zones (v1.1.7, complete in v1.8)

The server runs in UTC on Vercel; the user doesn't (and travels — Shanghai,
Toronto, Valencia). Every day, week and month the user reads is a calendar
day in **their** zone; the runtime's own zone (server or browser) is never
used for one.

- The browser reports its IANA zone in a `tz` cookie
  (`components/timezone-sync.tsx`, in the root layout). On a new or changed
  zone it refreshes the page once — unless it's a page you edit on
  (`refreshesOnZoneChange`: the logger, workout/template editors, import),
  which picks the cookie up on its next request. An open workout is never
  refreshed under you. The cookie is rewritten on every visit: Safari caps
  script-set cookies at 7 days, and a lapsed cookie means a UTC render.
- Server code reads it with `getUserTimeZone()` (`server/timezone.ts`;
  invalid or missing values fall back to UTC). It is request-scoped: pages
  and actions read it and pass the zone into services and pure lib
  functions as a **required** parameter, because CLI scripts call services
  outside a request (they pass the machine's zone).
- `lib/timezone.ts` is the one calendar toolkit. `zonedParts` (wall clock
  in a zone), `startOfZonedDay` (local midnight as an instant, DST-safe),
  and day numbers (`dayNumber`, `calendarOf`, `zonedDay`, `startOfDay`,
  `zonedDayKey`, `calendarDaysBetween`): a calendar day as one integer, so
  "N days ago", "next Monday" and "the 1st of next month" are arithmetic on
  days, never `± 24 h`. DST weeks are 167 or 169 hours; adding `WEEK_MS`
  (removed in 1.8) is what broke the exercise chart's weeks in Madrid and
  Toronto. **Step on integers, not instants:** weeks are Monday day numbers
  (`mondayDayOf`, ± 7), months are month indexes (± 1); instants are only
  derived at the end (query bounds, chart x values). An instant cursor
  drifts across DST and stalled forever where DST skips midnight on a 1st
  (Asunción 2023). `startOfZonedDay` returns a day's real first instant even
  when DST moves midnight itself (skipped: Santiago, Havana, Azores; doubled:
  Jerusalem 2001) — checked for every IANA zone, every 1st and Monday,
  1995–2030. `lib/dates.ts` builds week math and every formatter on top,
  by hand rather than `toLocaleDateString`.
- **Client components get the zone as data, not a context.** Lists receive
  labels already formatted on the server (`dateLabel` on start sources,
  `importedLabel` on import batches); the exercise page passes `timeZone`
  and a server `nowMs` into `AnalyticsPanel`/`StrengthChart`, so chart
  buckets, ticks and tooltips match the history rows and the server render
  matches hydration.
- Counts read as days are calendar days: "Not trained in 14 days", "No back
  work in 12 days", average days between sessions. Rolling windows (the
  28-day trend, the 90-day insight fetch) stay in hours.
- Import: dates in notes are the user's calendar days. The parser's
  "today" is the user's day; commits store `<date>T12:00:00Z`; and an
  existing workout's day is `workoutDayKey` — an imported row (noon UTC in
  a batch) by its stored UTC date, a live row in the user's zone — so the
  duplicate check works in every zone, UTC+12…+14 included. Two sessions on
  one day inside an import are allowed (flagged for review) and commit
  skips only dates that existed before the run (1.8 fix: it used to drop
  the second one silently); an exact copy of an earlier workout in the same
  import (same date, name, exercises and sets — a chunk pasted twice) is a
  duplicate, unticked by default. Export CSV dates, batch ranges and integrity text
  use `workoutDayKey` too; file names use the user's day.
- Timeline paging carries the first page's zone (`TimelinePageDTO.timeZone`)
  so a cursor is never reinterpreted in another zone; months are keyed
  `YYYY-MM`, and the view is keyed by zone so a zone change starts over.
- Imported workouts are stored at 12:00 UTC: the right day anywhere between
  UTC−11 and UTC+11, and possibly "after now" on their own day — never
  filter history with `date <= now` (v1.2.0 "Next up" bug). Live workouts
  store the real instant (first one: 15 Dec 2026). **Known limit:** screens
  and charts read every row in the user's zone, so from UTC+12 (New
  Zealand, Fiji, Tonga, Kiribati) imported workouts show one day late.
  Exact everywhere would need a stored calendar-day column for imported
  rows (a migration); not worth it unless training there.
- Tests pass zones explicitly and build instants with `Date.UTC`/ISO
  strings; the suite passes with the machine set to UTC, Shanghai, Toronto
  and Kiritimati (`TZ=… npx vitest run`).

## Design system: quiet lists (v1.2)

The user picked direction A of two mockups ("quiet lists", like iOS
Settings / Apple Health) over a bold, single-focus layout. Rules:

- **Grouped lists, not card piles.** `components/ui/list.tsx`:
  `ListSection` (sentence-case label + optional action) above a
  `ListGroup` (one rounded surface) of `ListRow`s separated by hairlines
  inset to the text start. Cards stay for things that are genuinely one
  object (a chart, a form).
- **One bronze action per screen.** Today's "Next up" is a bronze card;
  summaries that aren't actions (Progress, Exercise "Next time") are tufa
  cards. Text on bronze is basalt `text-on-accent` (6.9:1; white would be
  2.85:1), `text-on-accent-muted` 5.4:1. See "Visual system (NITOR)".
- **Quiet labels:** sentence case, `fg-muted`, no uppercase tracking.
- **Navigation:** four tabs (Today, Workouts, Exercises, Progress =
  `/insights`). Templates, Import and Settings are a quieter sidebar
  group and, on the phone, links at the top of Settings (reached from
  the initial button on Today). The empty Analytics and Body placeholder
  pages are out of the navigation.
- **Today** (`app/page.tsx`): "Next up" = `lib/next-up.ts` (the regular
  split — a name repeated in the last 28 days — trained longest ago; one
  tap repeats its latest session), week strip + "N of usual"
  (`lib/week.ts`, 8-week average) + streak (plain text, "3 weeks in a
  row"), two insights, three recent
  workouts with "Today/Yesterday" labels.
- **Workouts** (v1.3, `app/workouts/page.tsx`): one `ListSection` per
  month ("10 workouts"), rows with a weekday/day date column
  (`ListRow leading`), "N exercises · duration · location", and a bronze
  rise glyph when the workout set a record (since 2.0; it replaced a
  trophy with a count). A round "+" (`StartWorkoutLauncher`)
  opens the start sheet.
- **Workout page** (v1.3, `app/workouts/[id]/page.tsx`,
  `getWorkoutDetail`): eyebrow date (user's zone) + location, a stat strip
  (duration, sets, volume, records), one group per exercise: the name with
  the change vs last time, the sets with their records, and a "Last time"
  line. "Last time" is the exercise's session **strictly before this
  workout's date**, so an old workout compares with what came before it.
  The change follows double progression (`lib/compare.ts`): the top
  working weight decides; at the same top weight, the total reps done at
  it (bodyweight = 0 kg): "+2.5 kg", "+2 reps", "Same", "First time".
  The sign carries direction, not colour: gains travertine, drops and
  "Same" pumice (`ChangeLabel`).
- **Exercises** (v1.4, `app/exercises/page.tsx`, `getLibraryOverview`):
  "yours first" (`lib/library.ts`): Recent (last 28 days, newest first,
  with the latest top set and the change vs the session before), Earlier
  (done before, by last session), Not done yet (A–Z, muscles + equipment).
  Search (names + aliases) flattens to one ranked list. The data is one
  SQL pass (`$queryRaw`, Postgres window functions: session count + the
  latest two entries per exercise) plus the sets of the recent ones —
  the only raw SQL in the app, because Prisma can't aggregate across the
  workout relation and loading all ~3,500 entries was the alternative.
- **Exercise page** (v1.4, `app/exercises/[id]/page.tsx`): eyebrow
  equipment + primary muscles, "N sessions since …", the engine's
  "Next time" target as the hero, Trends (insight rows), Records (rows
  with dates), Progress (range picker beside the label, strength and
  volume charts), History (every session newest first with its change,
  rows open the workout page), Lifetime (3×3 grid), Notes.
- **Progress** (v1.5, `app/insights/page.tsx`, `getProgressReview`): a
  Month / Quarter / Year switch in the URL (`?period=`, so the server
  loads only that period; `PeriodSwitcher` dims the page while it loads).
  `lib/progress-review.ts` takes the calendar period so far in the
  user's zone and compares it with **the same number of days** at the
  start of the previous one ("December so far" vs "1–14 Nov"; the whole
  previous period once it's shorter, e.g. March vs February). Hero:
  workouts, volume (tonnes), records with deltas. Then a bar chart
  (volume / sets / workouts per day, week or month — buckets in the
  user's zone), Records (one row per exercise per workout: the headline
  record, "Heaviest · 10 Dec"), Moving up (top 5 exercises whose best
  set beat the comparison span — weighted sets by estimated 1RM,
  bodyweight by reps, never mixed), and the full insight feed
  (`#insights`, where Today's "More" lands). Two queries (workouts with
  sets, records) replace the old five. "Next session targets" was
  dropped: the logger prefills them, exercise pages show them, Today
  shows the most overdue one. Best-set comparisons surface data
  outliers (a misread import line reads as a big jump) — fix the data,
  not the ranking.
- Shared pieces: `ListRow`, `BackLink`, `ChangeLabel`, `SetsSummary`
  (wraps between weight groups only), `ShowMore` (first rows + "Show
  all"), `formatRecordValue` (`lib/record-format.ts`).
- **Logging** (v1.6): see "Active workout: client architecture".
- **Settings** (v1.7, `app/settings/page.tsx`): Workouts (Templates,
  Import), Your data (download archive / sets as plain `<a download>`
  rows — never `Link`, which would prefetch an export — and "Check
  data", which runs the integrity audit only on request via
  `checkDataAction`; the page itself shows five cheap counts), Account
  (email, the time zone the app is using, Sign out), a "NITOR · 2.0.0"
  colophon on phones (the desktop sidebar shows the version). No
  preferences: the rest timer was removed and kg is the only unit.
- Rollout complete (v1.2–1.7): every screen uses the quiet-list style.


## Visual system (NITOR, v2.0)

The app's identity is NITOR (Latin "I push against"); sources, palette and
rules are in `docs/brand/README.md`, the rollout plan in `NITOR-PLAN.md`.
Tokens live in `globals.css` (`@theme`); components use only tokens.

- **Stone grounds:** basalt `bg` #0B0B0C, tufa `surface` (grouped lists),
  lava `surface-2` (raised: menus, tooltips, chips), hairline `border`.
  Travertine `fg`, pumice `fg-muted`; `fg-subtle` only directly on bg or
  surface — inside lava, translucent or tinted grounds use `fg-muted`.
- **One accent, used for the action.** Aes bronze marks the single action
  that matters on a screen (Today's card, the log button, the primary
  button of a sheet or form, the header start/resume), the active tab and
  the next target. Links, back links, chips, tiles, dots and inputs are
  neutral; a hover or a selected state never turns bronze. Focus rings are
  travertine so they separate from bronze fills.
- **Porphyry is for record moments only**, and only as a fill with
  `on-record` text (as a text colour it would be 1.8:1).
- **Semantic colours are de-neoned:** sage success, dull straw warning,
  cinnabar danger. Cinnabar is the one sanctioned red: destructive actions
  and errors, as text or tint, never a fill. A destructive control never
  sits beside a bronze one of the same shape (bronze and cinnabar merge
  for deuteranopes).
- **Type:** Geist for the UI with tabular figures; the display face
  (Marcellus via `next/font`, `.wordmark`, `font-display`) appears at most
  once per screen, regular weight, tracked capitals.
- **Guards:** `lib/contrast.test.ts` (WCAG for every ink × ground stack in
  use, composites included) and `lib/brand-guard.test.ts` (no raw
  white/black or hex outside `lib/brand/`, no springs, no porphyry text,
  no translucent focus rings or text inks, no `fg-subtle` on raised or
  tinted grounds, no trophies or streak flames).

### Name and mark (2.0)

- **Name:** "NITOR" is the manifest name and short name, the default title
  (`%s · NITOR` for pages), `applicationName` and the Home Screen label;
  the description is "Strength log.". `robots` is `noindex, nofollow` until
  the name has trademark clearance.
- **The mark as code:** `lib/brand/mark.ts` holds the I longa as polygons
  on a 100-unit grid in three cuts — `master` (UI), `icon` (app icons
  120 px and up), `favicon` (16–48 px favicon and the 14 px Settings
  colophon) — with `markPath` and
  `markBounds`. React and the icon generator both draw from it;
  `docs/brand/*.svg` are the same drawings for designers.
  `lib/brand/colors.ts` holds the few brand hex values for places tokens
  can't reach (manifest, theme colour, generated images, the email).
- **Components** (`components/brand/mark.tsx`): `Mark` (inline SVG in
  `currentColor`, decorative unless given a `label`), `Wordmark` (Marcellus
  capitals with the I stretched into an I longa) and `RecordRise` (the
  record glyph, made with `createLucideIcon` so it sizes like the other
  icons and fits `ListRow.icon`).
- **Placements, once per screen:** the desktop sidebar (mark + wordmark),
  sign-in (mark + wordmark; the sidebar and tab bar are hidden on
  `/signin`, so the wordmark never shows twice —
  `components/layout/app-chrome.tsx` decides where the chrome shows and
  drops the sidebar padding there; a signed-in visitor gets a "Continue to
  Today" link instead of the form), a small bronze mark in the Today header on phones (on
  desktop the sidebar already carries it), and on phones a Settings
  colophon ("NITOR · 2.0.0", small mark in `fg-subtle`) — a colophon, not
  an accent.
- **One list of PWA assets:** `lib/brand/pwa-assets.ts` names every icon
  and splash and the service worker's precache. `layout.tsx` (apple icon,
  startup images), `manifest.ts`, the service worker and
  `scripts/generate-icons.ts` all read it, and `pwa-assets.test.ts` checks
  that each file exists in `public/`. Files are named `nitor-…`, so the
  rebrand busts every cache, including iOS's. Seven splash sizes (through
  the 16/17 Pro, Pro Max and Air). The tab icon is `app/favicon.ico`
  (favicon cut at 16/32/48); metadata declares only the apple icon so the
  ICO wins. Regenerate everything with `npx tsx scripts/generate-icons.ts`.
- **Records without trophies:** no trophy or streak flame anywhere ("3
  weeks in a row" stays as text). Today and Timeline rows carry a trailing
  bronze `RecordRise` (with an aria-label, no count). Porphyry appears only
  on the "new best" insight tile (Today, and the full insights list it
  links to); standing-best lists (Progress
  records, exercise Records, which include baselines) are neutral. One
  vocabulary everywhere — **Heaviest · Est. 1RM · Most reps · Session
  volume** — from `RECORD_LABELS` and `formatRecordValue` in
  `lib/record-format.ts`, in `RECORD_ORDER` everywhere except the finish
  summary, which keeps the server's order until 2.1 regroups it per
  exercise.
- **Sign-in email** (2.0.1): our own, in `lib/sign-in-email.ts`, wired in
  as the Resend provider's `sendVerificationRequest` and sent the way
  Auth.js sends it (same endpoint, same error, so the sign-in action's
  handling is unchanged). Auth.js's built-in email put the web address in
  the subject ("Sign in to workout-tracker-….vercel.app"); ours says
  "Sign in to NITOR" and names the address only in the small print, where
  it explains something real: a sign-in counts only on the address the
  link opens, and Vercel serves the app under several. A light page from
  the `EMAIL` palette in `lib/brand/colors.ts`: button in bronze ink
  (bronze fails 3:1 on white) with travertine text (5.0:1), checked in
  `contrast.test.ts`. Fallback sender `NITOR <onboarding@resend.dev>`;
  `AUTH_EMAIL_FROM` in Vercel overrides it; a bare address gets the NITOR
  name (`senderWithName`), and a blank value falls back rather than sending
  from an empty address. The top-level `theme` in
  `auth.ts` now only styles Auth.js pages the app doesn't replace (the
  sign-out confirmation at `/api/auth/signout`).
- **Exports** are named `nitor-export-YYYYMMDD.json` and
  `nitor-sets-YYYYMMDD.csv`, but the archive's `meta.app` stays
  `"workout-tracker"` (format 1): restore checks it, and a new id would
  orphan every existing backup. `lib/archive-format.ts` holds the id, the
  format and `isSupportedArchiveMeta`, shared by export and restore.
- **Version 2.0.0** changes the service worker cache to `wt-2.0.0` (the
  `wt-` prefix and the `wt-active-snapshot` key keep their names) and, as
  every version bump does, discards a stored active-workout snapshot.

## Export & backup

`/api/export/json` — the complete archive: user, exercises (with muscles +
aliases), workouts (all sets), templates, goals, body metrics. References use
**names, not ids**, so the archive is human-readable and re-importable via
the alias matcher. Derived data (PRs) is deliberately excluded — it replays
from history. `meta` carries app version, format version, timestamp, unit
system, counts, and an embedded **integrity report**. `/api/export/csv` —
one row per completed set for spreadsheets. Files download as
`nitor-export-YYYYMMDD.json` / `nitor-sets-YYYYMMDD.csv` (the user's day);
`meta.app` stays `"workout-tracker"`, format 1 (`lib/archive-format.ts`),
so 1.x and 2.x archives restore alike.

## Integrity tooling

`npm run db:check` (service: `server/services/integrity.ts`, also run from
"Check data" in Settings and embedded in exports; the record replay runs 8
exercises at a time — about 30 s from a laptop far from the database, vs
106 s one by one). Checks: stale active workouts,
completed workouts without completed sets, planned sets inside completed
workouts, implausible set values, exercise-name collisions after
normalization, and — the strongest — a **full PR replay diff**: stored
records must exactly equal what the engine derives from history. Fail-level
issues exit non-zero.

Import runs are grouped by `Workout.importBatchId` and reversible from the
Import page (hard delete + PR replay); dev sample data uses the
`"sample-data"` batch id.

## Performance (measured 2026-07-09, 47 workouts / 707 sets, local SQLite)

| Operation | Time |
|---|---|
| Dashboard insights (cold) | 19 ms |
| Exercise analytics page data | 4 ms |
| Timeline (full history) | 50 ms |
| Rec-driven prefill per exercise | 2 ms |
| Repeat workout (5 exercises) | 5 ms |
| Import preview, 600-workout export (44 KB) | 78 ms |
| Full JSON export incl. integrity audit | 38 ms |

Scaling notes (documented, not pre-solved): the timeline is month-paged since
v1.3 (it loaded all history before; with 677 imported workouts that was
~180 KB and the slowest page); `getInsightFeed`'s 90-day
in-memory pass and the import commit's sequential creates are the next
candidates. Nothing is worth optimizing at current or near-term scale.

## Authorization (v1.1.1)

Two layers, following the Next.js authentication guide:

1. **`src/proxy.ts`**: an optimistic gate that only checks the session
   cookie and redirects signed-out visitors to `/signin`. It requires
   `auth.user`, not just a truthy auth object, so a misconfigured Auth.js
   fails closed (verified with `AUTH_SECRET` missing).
2. **`getOwnerUser()` in `server/services/user.ts`**: the actual security
   boundary. Every service resolves the acting user here: a valid session
   email must match a `User` row, otherwise it throws `UnauthorizedError`
   (server actions return it as an error result, export routes answer 401).
   Memoized per render with React `cache`.

The only ways past layer 2 are the development bypass (`AUTH_DISABLED=1`,
inert in production builds; shared helper `lib/auth-mode.ts`) and
`runAsSystem()`, an `AsyncLocalStorage` context used by trusted local
scripts (`db:check`, `db:restore`) that is unreachable from HTTP. Both are
covered by `user.test.ts`.

Security headers (frame-ancestors, nosniff, referrer and permissions
policy, HSTS) are set for all routes in `next.config.ts`. A full CSP is
still deferred.

**Accepted residual advisories (2026-12):** 4 "high" findings remain in
`npm audit`, all inside the Prisma CLI's config loader (`@prisma/config` →
`effect`, `deepmerge-ts`). They run only at build/migrate time against our
own config, never on a request path. The real fix is Prisma 7, which needs
Node ≥ 20.19 (see "Known environment constraints").

## Accessibility

Reviewed: global `:focus-visible` ring; sheets are `role=dialog` with
Escape, scroll lock, focus-in on open and focus-restore on close; segmented
controls are radiogroups with arrow-key navigation and roving tabindex;
icon-only buttons carry `aria-label`s; charts are `role=img` with
descriptions and their data is duplicated in the session-history list; motion
respects `prefers-reduced-motion`; touch targets ≥ 32 px on dense rows,
40 px for primary logging controls; text contrast ≥ 4.5:1, asserted for
every ink × ground pair in use by `lib/contrast.test.ts` (pumice 5.7:1 on
basalt; `fg-subtle` 4.95:1 and only directly on bg or surface). Known
gaps: menus lack arrow-key navigation (Escape + click-outside only); no
full focus trap inside sheets (focus can tab out); both acceptable for a
single-user tool, noted for V2.

## Known limitations

- Single-user by construction (seeded owner, one allowlisted sign-in
  email; see "Authorization").
- `toEntryDTO` fetches last-session history per exercise (N+1); at ≤10
  exercises per workout on local SQLite this is single-digit milliseconds —
  revisit only if measured.
- Reducer dispatches re-render the whole entry list; at realistic workout
  sizes this is unmeasurable, so no memoization yet.
- Long-press stepper repeat, custom numeric keypad, and superset
  auto-advance are deliberate polish backlog.
- Cardio sets are rep-based; structured duration/distance is a schema
  extension noted above.

## Roadmap

1. ~~Exercise detail pages, analytics, insights~~ — shipped in Milestone 4.
2. **Templates** — CRUD + save-workout-as-template (start-from-template
   service path already exists).
3. **Import** — Apple Notes parser with preview-before-commit (aliases and
   the PR replay engine are already import-ready).
4. **Global analytics page** — cross-exercise dashboards (muscle-group
   volume, frequency heatmap) on the same lib/analytics spine.
5. **Recommendation → logger integration** — prefill planned sets from
   `recommendNextSession` instead of last session's raw values.
6. **Export, body metrics, goals UI, deployment (Postgres).**

## Future extensions (designed-for, not built)

- **Structured cardio**: add `durationSec` / `distanceM` to `WorkoutSet`;
  cardio exercises already exist in the library.
- **Progress photo storage**: `ProgressPhoto.filePath` sits behind a storage
  adapter — local disk now, S3-compatible later.
- **Auth / multi-user**: every record already carries `userId`; add an auth
  provider and scope queries.
- **Apple Health, nutrition, wearables**: new models keyed by `userId` + new
  services; nothing existing changes.
