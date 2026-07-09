# V1.0 Retrospective

Written at the close of stabilization, before daily use begins. Candid by
design.

## What worked well

- **Design-first milestones.** Agreeing on the schema and the logging
  interaction model before code meant neither ever needed a structural
  rewrite. The most consequential artifacts in the repo are still the
  Milestone 1 schema and the Milestone 3 wireframes.
- **Pure-core, thin-shell architecture.** Every hard problem (PR detection,
  prefill, recommendations, progress trends, the Notes parser) lives in
  `lib/` as pure functions with tests. Services fetch, components render.
  This is why 104 tests run in ~300 ms and why the PR replay diff in
  `db:check` can prove correctness instead of asserting it.
- **Replay over patching.** Recomputing PR history from scratch on every
  change (finish, edit, delete, import, undo) traded a few milliseconds for
  a system that converges to correct no matter what order things happen in.
  It made import undo trivial to trust.
- **Derived data stays derived.** Streaks, trends, insights, and
  recommendations are computed on demand. Zero cache-invalidation bugs in
  five milestones because there are no caches.
- **The reliability contract of the logger** (persist every tap, serialized
  mutation queue, resume-from-anywhere) was built once in Milestone 3 and
  never needed revisiting while everything above it changed.

## Decisions I would change

- **`window.confirm` and hand-rolled menus should never have shipped** in
  Milestone 3 — rebuilding them in 3.5 cost more than doing it right once.
  Primitives first, features second.
- **`router.refresh()` after `router.push()`** was cargo-culted in and
  caused two rounds of "stuck navigation" debugging. Should have read the
  router-cache semantics on day one.
- **`toLocaleDateString` burned us twice** (server/browser ICU disagree on
  comma placement → hydration mismatches). The deterministic formatters in
  `lib/dates.ts` should have been the rule from the start.
- **Baseline PRs celebrated as achievements** shipped in Milestone 3 and had
  to be walked back with a schema change. "First data point ≠ achievement"
  was foreseeable.
- The **sample-data marker in user-visible notes** was expedient and wrong;
  `importBatchId` (stabilization) is what it should have been initially.

## Remaining technical debt

- `getInsightFeed` is one long function; split per insight type before
  adding a seventh.
- A deload recommendation can target below existing back-off sets —
  documented trade-off, revisit with real-use feedback.
- Import preview cannot edit individual sets (resolution/date/include only).
- Menus lack arrow-key navigation; sheets lack a hard focus trap.
- `dev-data.ts` duplicates the PR-replay glue (kept dependency-light on
  purpose, but it's the third copy of session-building glue; two were
  unified in stabilization).
- Recommendation copy is English-only, hardcoded.

## Future opportunities (V2 candidates, after weeks of real use)

- Real-history import feedback loop → parser fixtures from actual Notes.
- Body metrics + goals UI (schema has waited patiently since Milestone 1).
- Global analytics page (muscle-group volume, frequency heatmap) on the
  existing lib/analytics spine.
- JSON archive re-import (the export format was designed for it).
- Deployment (Postgres migration path documented), then Apple Health.
- The AI layer, wrapping — never replacing — the deterministic engines.

## The one-sentence lesson

Every part of this app that stayed easy to change is a part where the logic
was pure, tested, and separated from I/O on day one; every bug that cost a
debugging session came from the seam where framework behavior met
assumptions.
