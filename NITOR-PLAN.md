# NITOR — plan for applying the identity to the app

Status: **M0–M2 built for 2.0.0 (2026-12-16); M3 (2.1.0) not started.** Written 2026-12-15 against v1.8.0 (`19716f5`).
Basis: three read-only inventories of the codebase (105 touchpoints) and three adversarial reviews of a first draft (code truth, completeness/risk, brand/UX). The changes that review forced are marked ⟲.

## Shape

| Milestone | What | Release |
|---|---|---|
| M0 | Put the brand sources in the repo | with M1 |
| M1 | Stone & bronze — palette, ink, motion, missing error pages | **2.0.0** |
| M2 | Name & mark — name, icons, wordmark, email, records without trophies | **2.0.0** |
| M3 | Record moments — the rise (live + after), the tablet, voice | **2.1.0** |

Each milestone is built, verified, shown with screenshots and approved before the next begins. M1 and M2 ship together because a bronze UI under an iris-dumbbell icon is incoherent, and so a trophy-free NITOR is what ships ⟲. M1 alone wouldn't force an iPhone reinstall; M2's icon and name do.

No database schema change anywhere. `prisma/schema.prisma` is not touched (not even comments) ⟲. M3 adds one read query that uses the existing `@@index([exerciseId, type, date])`.

**Plumbing that keeps its old name:** export `meta.app: "workout-tracker"` (restore requires it, so renaming would orphan every backup), package.json `name`, the `wt-` SW cache prefix, the `wt-active-snapshot` key, the GitHub repo, the Vercel project/domain, manifest `id: "/"` and `start_url`.

## M0 — brand sources into the repo ⟲
The I longa geometry, tabula frame and generator only exist in a scratchpad that can be wiped.
- `docs/brand/`: ilonga master, icon cut, favicon cut, light tile, tabula-frame SVGs + a README with palette, type, devices, never-list, cautions.
- This file stays as the design record (like V1.1-DESIGN.md).

## M1 — Stone & bronze (2.0.0, part 1)

### Tokens (`src/app/globals.css`)
| Token | Now | NITOR | Notes |
|---|---|---|---|
| bg | #0a0a0c | **#0B0B0C** basalt | |
| surface | #121216 | **#161615** tufa | grouped lists |
| surface-2 | #1a1a20 | **#21201E** lava | raised: menus, tooltips, chips |
| border | #232329 | **#2C2B29** hairline | |
| border-strong | #34343d | **#3A3835** | no spec value; 1.68:1 |
| fg | #f4f4f6 | **#ECE6DA** travertine | 15.8 / 14.6 / 13.1 |
| fg-muted | #9d9da9 | **#8F8A80** pumice | 5.7 / 5.3 / 4.7 |
| fg-subtle | #6b6b78 (fails AA today: 3.3–3.8) | **#847F76** | 4.95 / 4.55; **only directly on bg or surface** ⟲ |
| accent | #6e79f7 | **#B8935A** aes bronze | |
| accent-hover | #838dff | **#C9A46B** | basalt ink 8.4 |
| accent-strong | #4f5ae0 | **#B8935A** | hero and primary share one bronze |
| accent-pressed | — | **#A6824D** new | log button `active:` (would be a no-op otherwise) |
| accent-soft | #6e79f724 (hard-coded) | `color-mix(in oklab, var(--color-accent) 14%, transparent)` | |
| on-accent | — (white, 2.85:1 on bronze ✗) | **#0B0B0C** new | 6.89 |
| on-accent-muted | #eceeff | **#2B2418** | 5.38 |
| success | #30d158 | **#8FB59A** sage | done states only |
| warning | #ffd60a | **#D2B66E** dull straw ⟲ | 8.3+ on all grounds; below bronze in chroma |
| danger | #ff453a | **#E5674F** cinnabar | the one sanctioned red (minium): text and tint only, never a fill, chart, record or mark ⟲ |
| record | — | **#6E2233** porphyry new | fill only (as text 1.5–1.8:1 ✗) |
| on-record | — | **#ECE6DA** new | 8.71 |
| chart-2 | #0d9488 | see charts | |

Soft variants via color-mix. Rewrite the stale comments (hero "5.4:1", chart "ΔE 61.5" are no longer true).

### Ink flip (white on bronze fails)
- 22 `text-white` on accent fills in 14 files → `text-on-accent` (verified count).
- 3 `bg-white text-accent-strong` discs → `bg-on-accent text-accent` (next-up-card 60/75, exercises/[id] 140).
- `button.tsx` primary variant; remove its `focus-visible:outline-accent` override ⟲.
- import-flow checkboxes `accent-[var(--color-accent)]`: check the tick in Safari and Chrome.

### Bronze allocation — scarcity made explicit ⟲
After a pure token swap, Today would show 8 kinds of bronze (9–12 marks) and the logger 7. Bronze stays only on:
the Today hero (the action) · the logger's log button · the primary button inside a sheet or form (sign in, confirm, save template, import, finish) · Workouts header start/resume · the active tab · the Mark · the exercise's next target value · (M3) the rise.

Everything else goes neutral:
- Text links, back links, More / View all / Show more → `text-fg font-medium`.
- Week-strip dots → `bg-fg`.
- Settings, recommendation and overview icon tiles → neutral tone.
- Up-next check, RPE chip, picker filter chip, template "Auto" chip → lava/travertine.
- Exercise progress segments → fg (done) and fg-muted (current).
- Dropset and warm-up labels → fg-muted (the letter carries the meaning).
- Logger header Finish → neutral, so log is the one bronze action on that screen.
- SW update toast → neutral.

### Heroes ⟲
- Today hero stays a bronze card (it's the action).
- Progress and Exercise heroes are non-interactive and become tufa cards with travertine numerals: a bronze fill there reads as a button that does nothing.
- The Exercise card shows the next target in bronze text.
- Rule in ARCHITECTURE: "one bronze action per screen".

### Direction without colour
- ChangeLabel: gains in travertine (font-medium), drops in pumice, no arrow. The sign already carries direction, and tests pin the strings.
- Same for the Progress movers (insights 109/117) and the consistency tone (analytics.ts:388).
- Auto-advance banner → neutral surface, no sage fill.

### Charts
- Volume bars → neutral (fg-muted), with the current/active bar in bronze.
- Strength chart: weight in bronze, Est. 1RM as a **dashed pumice** line. That retires the teal second hue (one accent), and dash is the secondary encoding for an estimate.
- Legend and tooltip keys render as small SVG lines so the dash shows ⟲.
- Re-run the dataviz validator; fallback is dashed teal.
- **Outcome (2026-12-16):** dashed pumice failed the validator (bronze vs. pumice ΔE 8.7 for normal vision, below the hard floor of 15; pumice also under the chroma floor). Shipped the fallback: weight in chart bronze `#C08F45`, Est. 1RM in dashed teal `#0d9488`, which pass every check on basalt and tufa (CVD ΔE 10.2, normal 19.2). Volume bars: the latest bar *with data* is bronze (the period runs on past today).

### Type
- Keep Geist for UI. It fills the spec's Inter/SF role, has tabular figures, and switching is churn.
- Add `Marcellus({ weight: "400", subsets: ["latin"], display: "swap", variable: "--font-marcellus" })`, plus `--font-display` in `@theme inline` and a `.wordmark` class (uppercase, .14em tracking, weight 400, `font-synthesis: none`). Never on PageHeader.

### Focus and inputs
- Focus ring → travertine, so it separates from bronze fills.
- Translucent `ring-accent/40–50` input rings → solid.

### Motion — "nothing bounces" ⟲
- One easing token `[0.22, 1, 0.36, 1]`: 400 ms for ceremony, 160–200 ms for UI.
- set-row check: spring bounce 0.5 → tween opacity/scale 0.9→1 over 0.2 s, no replay on remount.
- sheet (bounce 0.1) and sidebar pill (bounce 0.15) → tweens.
- Finish rows and auto-advance banner: explicit tweens (they fall back to Motion's default underdamped spring today).
- Delete the dead `hero`/`button` launcher variants with `animate-ping` (only `variant="icon"` is used).

### Pages that don't exist yet ⟲
`src/app/not-found.tsx` and `src/app/error.tsx` (and a minimal `global-error.tsx`). Today `notFound()` falls back to Next's built-in white/black page.

### Misc
- theme/background colour #0B0B0C in `viewport` and the manifest.
- Scrim `bg-black/60` → basalt.
- fg-subtle sites on lava, lava/60 or soft tints → fg-muted. Sites: set-row 163/185/224/242, start-workout-sheet 189 and 256/259, chart tooltip, finish stats, ChangeLabel neutral, timeline weekday on active row.

### Guards (new tests)
- `src/lib/contrast.test.ts`: evaluates an explicit list of ink × ground stacks, including alpha and color-mix composites (soft tints over bg/tufa, lava/50 and /60 over tufa, on-accent(-muted) × accent/hover/pressed, on-record × record) ⟲.
- `src/lib/brand-guard.test.ts` greps `src/**/*.tsx` for:
  - `text-white|bg-white|bg-black`
  - hex literals outside layout/manifest/brand
  - `Trophy|Flame` imports
  - `bounce:`
  - `text-fg-subtle` together with `bg-surface-2` or `/60` on one line

### Docs
ARCHITECTURE.md: tokens, real contrast numbers, "one bronze action", motion rule replacing ":319 springs with low bounce", the never-list.

## M2 — Name & mark (2.0.0, part 2)

### Geometry as code
`src/lib/brand/mark.ts` holds the I longa polygons on the 100-grid: master, icon cut (stems 7, diagonal 14, serif 3) and favicon cut (stems 10, diagonal 17, serif 4). One source for React and the icon generator.

### Components
`src/components/brand/mark.tsx`:
- `<Mark>`: inline SVG, currentColor.
- `<Wordmark>`: Marcellus caps, with the I-longa stretch on the I.
- Record glyph: a **bare rise** (short base and a taller vertical), never the N, built with `createLucideIcon` so it fits `ListRow.icon` ⟲.

### Placements (once per screen)
- Desktop sidebar: Mark + wordmark, font-normal.
- Sign-in: Mark + wordmark; the subtitle could be the pronunciation line "NEE-tor · Latin, I push against".
- Sidebar and tab bar hidden on `/signin` (both already read the pathname) so desktop doesn't show the wordmark twice ⟲.
- Today header: small bronze Mark, as in the approved mock (decision D6).
- Settings footer: "NITOR · 2.0.0" in sans with a small Mark in fg-subtle, phone only (`md:hidden`). A colophon, not an accent.

### Names
- Manifest name and short_name "NITOR"; description "Strength log." (manifest and metadata ⟲).
- Title default "NITOR", template "%s · NITOR"; `applicationName`; `appleWebApp.title` "NITOR".
- `robots: { index: false, follow: false }` until trademark clearance ⟲.
- Tab labels "Workouts" unchanged.

### Icons (`scripts/generate-icons.ts`, still zero dependencies)
- Drawing: polygon fill with 4×4 supersampling.
- Single source: `src/lib/brand/pwa-assets.ts` lists every icon, splash and precache path. layout.tsx, manifest.ts, sw.js and the generator all import it, and a test checks each path exists in `public/` ⟲.
- Renamed to bust caches: `nitor-192`, `nitor-512` (any, full-bleed basalt), `nitor-maskable-512` (mark ≈0.85 so the serif clears the 40% safe circle), `nitor-apple-touch-180` (opaque, full-bleed), `nitor-splash-WxH` ⟲.
- Splashes: the 4 existing sizes plus 1206×2622, 1320×2868 and 1260×2736 (16/17 Pro, Pro Max, Air).
- `src/app/favicon.ico`: ICO with PNG payloads 16/32/48 of the favicon cut. Header is 6 + 16n bytes ⟲. Replaces the stock Vercel triangle Next serves first today.
- Drop the unsized `icons.icon` PNG from metadata so the ICO wins in tabs ⟲.
- Delete old icons and the unused create-next-app SVGs.

### Service worker
Precache from pwa-assets. Version 2.0.0 → cache `wt-2.0.0`; activate already deletes old caches.

### Email
- `theme: { colorScheme: "light", brandColor: "#7A5C33", buttonText: "#ECE6DA" }` on the **top-level** NextAuth config ⟲. Bronze #B8935A fails 3:1 on the email's light page; light-mode bronze ink is 5.9:1.
- Fallback from-name "NITOR <onboarding@resend.dev>"; `.env.example` too.
- `AUTH_EMAIL_FROM` in Vercel overrides this; you update it there.

### Records without trophies (pulled forward from M3) ⟲
- Trophy (7 sites) and the streak Flame go. "3 weeks in a row" stays as text.
- Today and Timeline rows: trailing bronze rise glyph (aria-label kept, no count chip).
- Detail page set labels: neutral text.
- Porphyry appears only on the Today "new best" insight tile, and later the finish tablet. Standing-best lists (Progress records, exercise Records, which include baselines) get neutral tiles ⟲.
- One vocabulary: **Heaviest · Est. 1RM · Most reps · Session volume**, order weight > e1RM > reps > volume. Unify PR_TYPE_LABELS, RECORD_SHORT, finish-flow's duplicate formatter and the exercise page's PR_ORDER. Update progress-review tests.

### Exports
- Filenames `nitor-export-YYYYMMDD.json` / `nitor-sets-YYYYMMDD.csv` (export.ts:135/194; DEPLOYMENT.md:53).
- Extract `ARCHIVE_APP_ID` + pure `isSupportedArchiveMeta()` to `src/lib/archive-format.ts`, used by export and restore, and unit-test that file only. The restore script runs main() on import against production, so it must never be imported in a test ⟲.

### Docs
- README.
- ARCHITECTURE brand section.
- DEPLOYMENT §6 (ship and reinstall procedure, below).
- package.json/lock version 2.0.0 (edited by hand, no npm install).

## M3 — Record moments (2.1.0)

### One rule, kept apart from the engine ⟲
`computePrHistory` stays byte-identical. Changing it would rewrite history at the next finish and fail the integrity replay. A new pure `src/lib/rise.ts`:
- **Types that rise:** Heaviest and Est. 1RM; Most reps only for bodyweight sets; Session volume never (it's not a set).
- **No rise** when the exercise has no prior record of that type (a baseline).
- **Live:** beats the running best (history plus earlier sets today). Est. 1RM is rounded to 2 dp before comparing, because the stored values are rounded.
- **After finish:** the engine's stored non-baseline records, filtered by the same types. Known divergence: if two sets today both beat the old best, both rise live, and afterwards only the session's best keeps it.
- Regression test: engine output unchanged.

### Data
- `EntryDTO.bests` comes from one `groupBy` in `toWorkoutDTO`, bounded by `date < workout.date` (so edits of old workouts stay truthful), with baselines included.
- Add/replace paths: a single-exercise query.
- Test fixtures get `bests: null`.
- Version bump guarantees no old snapshot is parsed.

### The rise
- **Logger set row:** a 2px bronze rule in the row's left gutter (not over the W/1/2 label) ⟲, rising ~12 px above the row. scaleY, 400 ms, played only on the log transition, instant under reduced motion. Plus a visible "New best" label (mock), not only sr-only.
- **Last set of an exercise** (auto-advance leaves in 0.16 s): the rise plays on the neutral auto-advance banner instead, which reads "{name} · New best · 105 kg × 6" ⟲. Auto-advance is not delayed, because a delay would be a timer.
- **Done line:** "Done · New best · …" replaces the vs-last-time label when there is one.
- **Moment lines by type** ⟲: "New best · 105 kg × 6" · "New best · Est. 1RM 120 kg" · "New best · 15 reps".
- **Static rise:**
  - workout detail set rows
  - exercise History rows
  - list-view overview rows (edit mode)
  - Timeline and Today rows via a `hasRise` boolean, not prCount

### Finish sheet
- Title in Marcellus caps (decision D9): `titleClassName` on Sheet; keep the string title for aria ⟲.
- The **tabula** ⟲: a CSS box that grows, fixed SVG ansae (dovetail handles), bronze outline and inner rule, porphyry fill, travertine text (secondary lines travertine/80 = 6.1:1).
  - One exercise per two lines: name / "Heaviest · 105 kg × 6".
  - At most 3 rows + "and N more".
  - Session volume as a text line.
  - Bronze interpunct only inside ceremony.
- Server summary groups per exercise with exerciseId. This fixes "session volume always first".
- Copy: "Baselines set · N exercises", "Goal reached · X" as a plain line, "Saved as template", sentence-case "Next time".

### Voice pass
- "New record: X" → title X, subtitle by type as above. formatRecordValue fixes the unrounded e1RM and "2340 kg".
- Judgments go: "Consistency is up —", "slipped", "consider a change of stimulus", "watch recovery".
- Two coaching lines become facts: "Own … before progressing" and "push for".
- "Ready when you are" → "Today".
- Units stay "105 kg × 6": tests pin it, and it's clearer than the spec's unitless example.

## Decisions (tagged with the milestone they gate; recommendation first)
- **D1 · M1** Bronze allocation as listed above (vs. retinting everything by token).
- **D2 · M1** De-neoned semantics: sage / dull straw / cinnabar as the one sanctioned red, used for text and tint only (vs. keeping Apple's vivid colours).
- **D3 · M1** Progress and Exercise heroes become tufa cards (vs. three bronze heroes).
- **D4 · M1** Est. 1RM as a dashed pumice line, retiring teal (vs. dashed teal). → *Failed the validator; dashed teal used (see Charts).*
- **D5 · M2** "NITOR" for name, short name, title and Home Screen label, with "Strength log." as the description (vs. manifest name "NITOR — Strength Log").
- **D6 · M2** Small bronze Mark in the Today header, as in the approved mock (vs. no mark on Today).
- **D7 · M2** Export filenames renamed to nitor-… (vs. keeping workout-tracker-…). The archive's internal id stays either way.
- **D8 · M2** OK to remove and re-add the Home Screen app by the procedure below.
- **D9 · M3** Finish title "RECORDED." (vs. the spec's Latin moment "NITOR.").
- **D10 · M3** The rise rules in M3 (vs. also rising on weighted rep records). Fix the data outliers first?

## Ship procedure (both releases) ⟲
1. Push only between workouts. Check there's no active workout. A deploy halts the in-memory mutation queue, and the version bump discards a local snapshot.
2. After the 2.0.0 deploy: sign in with a magic link in Safari (new sender and button).
3. Use 2.0.0 for one workout in the old Home Screen app. Vercel instant rollback is still clean at this point.
4. Then remove the Home Screen app, sign in in Safari, Add to Home Screen. iOS freezes name, icon, splash and status bar at install, and removing the app deletes its cookies.

## Verification per milestone
- `npm test` (28 files / 243 cases + new guards), tsc, lint, `next build`.
- Preview with `.env.local` moved aside: read-only, nothing that writes.
- A **temporary fixture page** from M1 on ⟲ renders the logger, finish summary, sheets, menus, toast and error pages from fake DTOs, so nothing writes to production. It is deleted afterwards.
- Screenshots at phone and desktop: Today, logger (focus/list, up-next, editing), finish summary, Workouts timeline, workout detail, Exercise, Progress (+ chart tooltip), Templates + editor, Import review, Settings, Sign-in, Offline, 404, keyboard focus on the hero.
- Icon PNGs inspected at 16–512.

## Known deviations from the brand spec
- No record haptic: iOS web has no reliable vibrate, and no hacks.
- Geist instead of Inter.
- Units kept in moment lines.
- Cinnabar exists for destructive actions.
- Interpunct stays text-coloured in the UI.
- Teal survives as the second chart hue (D4 fallback), so "one accent" holds for the UI but not for the strength chart.

## Later (not in this plan)
- Share card (next/og; needs a Marcellus TTF download — ask first).
- Roman-numeral anniversary (blocked by the 2015 date bug).
- Light mode.
- Type-designed wordmark.
- Trademark clearance + own domain + sending domain before anything public.
- Consolidate the 13 hand-rolled primary buttons into `buttonVariants`.
- Data outliers (Leg Extension 105×33, Dip 95 kg, …) hold fake bests, so the rise can't fire on those exercises until they're fixed.
