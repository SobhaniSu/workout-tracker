# Deployment Runbook

Deploy NITOR from scratch using only this document. (The repo, npm
package and Vercel project keep the original name, `workout-tracker`.)
Architecture rationale lives in `V1.1-DESIGN.md`; this is the how.

## Prerequisites

- Node.js ≥ 20.9 locally, git, this repository
- Accounts: [Vercel](https://vercel.com), [Neon](https://neon.tech),
  [Resend](https://resend.com) (all free tiers suffice for one user)

## Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `DATABASE_URL` | Vercel + local | **Pooled** Neon connection string (`-pooler` host) |
| `DIRECT_URL` | Vercel + local | Direct Neon string — used only by `prisma migrate` |
| `AUTH_SECRET` | Vercel + local | `openssl rand -base64 32` |
| `AUTH_ALLOWED_EMAIL` | Vercel | The only email allowed to sign in |
| `AUTH_RESEND_KEY` | Vercel | Resend API key for magic-link emails |
| `AUTH_EMAIL_FROM` | Vercel (optional) | Sender, e.g. `NITOR <login@yourdomain>`; unset, it is `NITOR <onboarding@resend.dev>`. When set, it overrides the code's default; a bare address gets the name "NITOR", and a blank value falls back to the default |
| `AUTH_DISABLED=1` | **local only** | Skips sign-in in development; refuses to work in production builds |

## 1 · Database (Neon)

1. Create a Neon project → copy both connection strings (pooled + direct).
2. Create a `dev` **branch** in Neon for local development (same two strings
   for your local `.env`) — local SQLite is retired as of v1.1.
3. First-time schema: `npx prisma migrate deploy` (or let the first Vercel
   build do it).

## 2 · Email (Resend)

1. Create an API key → `AUTH_RESEND_KEY`.
2. Default sender `NITOR <onboarding@resend.dev>` works immediately; verify
   your own domain later and set `AUTH_EMAIL_FROM` (keep the `NITOR <…>`
   display name). The email itself (subject "Sign in to NITOR", a
   bronze-ink button) is `src/lib/sign-in-email.ts`.

## 3 · Application (Vercel)

1. Push the repo to GitHub and import it in Vercel.
2. Set the environment variables above (production scope).
3. Override the build command:
   `prisma migrate deploy && next build`
   — migrations apply before the code that needs them goes live.
4. Deploy. Vercel assigns `https://<project>.vercel.app`.

## 4 · Data migration (one-time)

From your machine, pointing at the **production** database:

```bash
DATABASE_URL="<pooled>" DIRECT_URL="<direct>" \
  npm run db:restore -- /path/to/nitor-export-YYYYMMDD.json
```

Archives from before 2.0 are named `workout-tracker-export-YYYYMMDD.json`;
they are the same format (`meta.app` is still `"workout-tracker"`) and
restore the same way.

The restore recreates everything by name, replays PR history, and finishes
with the integrity audit — it exits non-zero unless the audit passes. Then:

```bash
DATABASE_URL="<pooled>" npm run db:check
```

## 5 · Verify the deployment

- [ ] Visiting `/` unauthenticated redirects to `/signin`
- [ ] Magic link arrives; wrong email is rejected ("not authorized")
- [ ] Dashboard shows your restored history; `db:check` passes against prod
- [ ] Log a set in a workout; reload; it's still there
- [ ] `/api/export/json` downloads (only when signed in)
- [ ] Lighthouse: installable PWA

## 6 · Install on iPhone

Safari → your Vercel URL → sign in → Share → **Add to Home Screen**.
Launches standalone as "NITOR" with its icon and splash screen. Desktop
Chrome/Edge: install icon in the address bar.

iOS freezes the name, icon, splash screen and status bar at install. A
deploy never changes them on an installed app; a release that changes them
needs a reinstall, as below.

### Shipping 2.0.0 (NITOR) and reinstalling the Home Screen app

2.0.0 renames the app, replaces every icon and splash, and changes the
sign-in email. No database schema changes.

1. **Before pushing:** in Vercel → Project → Settings → Environment
   Variables, set `AUTH_EMAIL_FROM` (production) to a `NITOR <…>` sender,
   e.g. `NITOR <onboarding@resend.dev>` until you have your own domain. The
   variable overrides the code's default, so an old "Workout Tracker <…>"
   value would keep the old sender name. Vercel applies variable changes
   at the next deployment.
2. **Push only between workouts.** Check that no workout is active
   (Today's card would read "Resume …"). A deploy halts an open logger's
   in-memory mutation queue, and the version bump discards the local
   snapshot of the session, so unsaved sets in an open workout could be
   lost.
3. **After the deploy,** sign in with a magic link in Safari (sign out
   there first if Safari is already signed in). The email should come from
   "NITOR" and its button should be dark bronze with light text.
4. **Use 2.0.0 for one workout in the old Home Screen app.** It updates on
   the next launch or from the "Update ready" toast, and keeps its old name
   and icon. Until you reinstall, Vercel's instant rollback (Deployments →
   the 1.8.0 deployment → *Promote*) returns you cleanly to 1.8.0.
5. **Then reinstall:** remove the Home Screen app (long-press its icon),
   sign in in Safari, and Share → **Add to Home Screen**. Removing the app
   deletes its cookies and local storage; your data is on the server and
   isn't touched. Check the result: the label reads "NITOR", the icon is
   the bronze mark on basalt, the splash is basalt with the mark.

### Regenerating icons

Icons, iOS splash screens and `src/app/favicon.ico` are generated from the
mark's geometry (`src/lib/brand/mark.ts`) and the asset list
(`src/lib/brand/pwa-assets.ts`):

```bash
npx tsx scripts/generate-icons.ts
npx vitest run src/lib/brand/pwa-assets.test.ts   # every listed file exists
```

Commit the generated files. If a drawing changes after release, rename its
files in `pwa-assets.ts` too, so no cache (iOS's included) serves the old
image, and reinstall the Home Screen app.

## Updates & rollback

- **App**: every git push deploys; a new service worker activates on next
  launch (or via the in-app "Update ready" toast — never mid-workout).
  Rollback: Vercel dashboard → previous deployment → *Promote*. A release
  that changes the name, icons or splash screens needs the reinstall in §6.
- **Schema**: forward-only, additive migrations. Before anything
  destructive: take a JSON export first.
- **Data**: Neon point-in-time restore (or restore a JSON archive into a
  fresh branch and promote it).

## Backups & disaster recovery

Three independent layers:
1. **Neon PITR** — platform-level, automatic.
2. **JSON archive** — Settings → "Download JSON archive" (do this before
   imports and periodically; the file embeds its own integrity report).
3. **git** — all code and migrations.

Full recovery from nothing but an archive:
new Neon DB → set env → `npx prisma migrate deploy` →
`npm run db:restore -- archive.json` → `npm run db:check` → repoint Vercel.

## Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| `MissingAdapter` auth error | `VerificationToken` migration not applied — run `prisma migrate deploy` |
| Sign-in email never arrives | `AUTH_RESEND_KEY` missing/invalid; check Resend dashboard logs |
| Sign-in email still comes from "Workout Tracker" | `AUTH_EMAIL_FROM` in Vercel still holds the old display name; set it to `NITOR <…>` and redeploy |
| Signed in in Safari, but the Home Screen app asks to sign in again | Vercel serves the app under several addresses (`workout-tracker-neural-network1…`, `…-git-main-…`, …) and a sign-in counts only on the address the link opens (the email names it in its small print). Request the link, open it, and Add to Home Screen all on the same address |
| "This email isn't authorized" | `AUTH_ALLOWED_EMAIL` doesn't match. Case, surrounding quotes, and whitespace are ignored (since 1.1.2), so the address itself differs |
| "The sign-in email couldn't be sent" | Resend refused it or an auth env var is missing. Vercel → Logs shows the exact `[auth][error]` / `[signin]` line. Resend's default sender `onboarding@resend.dev` only delivers to the email address of the Resend account owner |
| Prisma "too many connections" | App is using the direct URL — `DATABASE_URL` must be the pooled string |
| First request of the day is slow (~1 s) | Neon free-tier autosuspend cold start — expected; paid tier removes it |
| `P1001: Can't reach database server` after a pause | Neon was waking up and the connection timed out. Since 1.1.3 the app adds `connect_timeout=15` to `DATABASE_URL` automatically (`src/lib/db-url.ts`); a URL that sets its own value keeps it |
| Stale UI after deploy | Old service worker still active — reload via the update toast, or twice |
| `AUTH_DISABLED` seems ignored | By design: it only works in development builds |
| `db:check` works but `next dev` says "URL must start with postgresql://" | A `.env.local` exists. Next.js reads it *before* `.env`; the Prisma CLI reads only `.env`. Fill it with real values or delete it |
| "Not signed in." errors / 401 from export with a valid-looking session | The session email has no matching `User.email` row. The first magic-link sign-in links it; check `AUTH_ALLOWED_EMAIL` matches |
| Vercel asks for a Vercel login before the app's own sign-in | Vercel Deployment Protection is on for the production domain. Turn it off for production (Project → Settings → Deployment Protection) to install the PWA; the app's own auth protects it |

## Infrastructure cost analysis (2026 pricing)

| Monthly | 1 user | 100 users | 1,000 users | 10,000 users |
|---|---|---|---|---|
| Vercel | $0 (Hobby) | $20 (Pro¹) | $20–60 (Pro + usage) | $150–400 (usage) |
| Neon | $0 (Free) | $19 (Launch²) | $69+ (Scale²) | $300–700 (custom²) |
| Resend | $0 | $0 | $0–20 | $20–90 |
| **Total** | **$0** | **~$40** | **~$110–150** | **~$500–1,200** |

¹ The first pricing cliff: Vercel Hobby prohibits commercial use — any
external users means Pro ($20/seat) on day one.
² **Neon compute is the first scaling bottleneck**, not storage: workout
data is tiny (your full history ≈ 250 KB), but every page is
`force-dynamic` and every logged set is a function + DB round-trip, so
compute-hours grow linearly with active users. The mitigation lever (page
caching / request coalescing) is documented, deliberately unused at
current scale.

**Recommendation:** this stack is effectively free for personal use and
survives a small beta (~100 users) at ~$40/month with zero changes. Before
any external launch past that, re-evaluate the database layer (Neon
vs. Supabase's flat $25 vs. co-locating compute) — but switching earlier
would be optimizing a bill that doesn't exist yet.
