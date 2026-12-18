# Climbing weekend

A private web app for one climbing weekend at three crags near Lonavala. The spec is `docs/SPEC.md` and the approved screens are in `docs/design/`.

## What's built

Phases 1 to 3 are done:

- Scoring in `lib/scoring.ts`, shared by the server and the phone. All 21 cases in `seed/score-tests.json` pass, plus tests for the cap, onsight, ranks, codes, the logging window and the after-log wording.
- Schema and database functions in `supabase/migrations/`.
- Sign-in by code or `/join#CODE` link, 60-day sessions, 10 attempts per IP per 10 minutes.
- Wall, list view, single-pitch log, multi-pitch log, after-you-log (with Undo and Share), My climbs (with Edit, Remove and Put back).
- Leaderboard with teams, climbers and each team's last check-in, refreshed every 20 seconds while visible. Check-in screen.
- Works with no signal: an installable PWA, a cached copy of the event, and an outbox for climbs, edits, removals and check-ins.

- Organise (from My climbs, organisers only):
  - Lock and reopen the results. Locked means nobody can log, change or remove a climb, organisers included.
  - People and codes: add teams and climbers, rename, move or delete them, and send a code by WhatsApp. A code shows once. Send code, Resend and New code all make a fresh one, cancel the old one and sign that person out. A climber with climbs can't be deleted.
  - Routes and scoring: crag multiplier, open or close a route, add or change a route, replace a wall photo, draw a route's line, bolts and number by tapping the photo, and edit points per grade. Scores are worked out from the climbs every time, so any change rescores everything at once.
  - Climbs: every climb, newest first, with Edit, Remove and Put back, and a hint when the same people log the same route twice within 30 minutes.
  - Dates and name, including the logging deadline (India time).
  - Export climbs as a CSV (cells that look like formulas are made safe) or everything as JSON.
  - Organisers can log for any team: the log screen has a "Logging for" picker.
- Every organiser endpoint checks the role on the server and writes to `audit_log`.
- A replaced wall photo is shrunk on the phone to 2000 px (which also drops its location data), stored in the `photos` table and served at `/photos/<id>` to signed-in people only.

Organiser screens need signal: they save straight to the server and say so if there's none. Fixing climbs goes through the outbox like any other edit.

## No signal

- Every screen is a static page that draws itself from the phone's copy of the event (`/api/state`, kept in IndexedDB). The service worker (`app/sw.js/route.ts`) caches those pages, the scripts and the wall photos. It only registers in production builds.
- Climbs, edits, removals and check-ins go into an IndexedDB outbox first (`lib/client/store.ts`), each with a UUID made on the phone, then get sent in order. The server treats a repeated UUID as the same climb, so a retry never saves twice.
- It retries on reconnect, on return to the tab, after 5, 10, 20, 40 and 60 seconds, and on Try again.
- A waiting climb is never shown as saved. The after-log screen says "Waiting to send" and calls its points a preview. If the server refuses one, the reason shows and it stays until discarded.
- Undo on a waiting climb drops it from the outbox. Undo on a saved one queues a removal.
- The phone needs to open the app once with signal (after signing in) before it works offline.

## How it fits together

- The phone only talks to our Next.js server. The server calls Supabase with the secret key, and only through Postgres functions (`supabase.rpc(...)`), so each page is one round trip and a climb is written in one transaction.
- Every table has row level security on with no policies, and the tables and functions are revoked from `anon` and `authenticated`, so the public key reads nothing. `0005_grants.sql` gives `service_role` the table rights it needs, for projects made with "automatically expose new tables" turned off.
- Scores are never stored. Each request loads the event with `event_state()` and scores it in `lib/standings.ts`.
- Climbs are never deleted. Removing one sets `removed_at`. Every log, edit, remove and put back goes in `audit_log`.

## Set up Supabase (Mumbai)

1. Make a project in the Mumbai region (`ap-south-1`).
2. Run the files in `supabase/migrations/` in order (`0001` to `0005`) in the SQL editor (or `supabase db push` if you use the CLI).
3. Copy the project URL and a secret key (Project settings > API keys).

## Set up Vercel

`vercel.json` pins functions to Mumbai (`bom1`) and adds a daily keep-alive cron job.

Set these environment variables (see `.env.example`):

| Name | What |
|---|---|
| `SUPABASE_URL` | Project URL |
| `SUPABASE_SECRET_KEY` | Secret key. Server only |
| `CODE_PEPPER` | Long random string. Changing it cancels every code |
| `CRON_SECRET` | Random string. Vercel sends it to `/api/cron/keepalive` |
| `APP_URL` | For example `https://climbs.example.com`, no trailing slash |

Make random values with:

```bash
openssl rand -hex 32
```

Free Supabase projects pause after a week without use. The cron job runs one query a day to stop that, but open the app the day before the event to check.

## Load the routes and make the first organiser

Put the same `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `CODE_PEPPER` and `APP_URL` in `.env.local` (it's in `.gitignore`). `CODE_PEPPER` must be the same as in Vercel, or the printed code won't work on the live site. Then:

```bash
npm install
```

```bash
npm run db:seed -- --name "Lonavala climbing weekend"
```

```bash
npm run organiser:create -- --name "Sahil" --team "Your team name"
```

The last command prints one code and a `/join#...` link. Only a hash of the code is stored, so it can't be shown again. `--team` is optional; with it you can log for teammates once they exist.

## Run it locally

You need Postgres 16. The app expects a Supabase-style REST endpoint, so `scripts/local-rest.ts` stands in for one, serving only the `rpc` calls this app makes.

```bash
psql -c "create database climbs"
```

```bash
for f in supabase/migrations/*.sql; do psql postgres://localhost/climbs -v ON_ERROR_STOP=1 -f "$f"; done
```

```bash
DATABASE_URL=postgres://localhost/climbs npm run dev:rest
```

With `.env.local` pointing at it (`SUPABASE_URL=http://localhost:54321`, `SUPABASE_SECRET_KEY=dev-secret`), in another terminal:

```bash
npm run db:seed && npm run organiser:create -- --name "Sahil" --team "Test team"
```

```bash
npm run dev:fake-teams
```

```bash
npm run dev
```

`dev:fake-teams` adds three teams of obviously fake climbers and prints their links. It refuses to run unless `SUPABASE_URL` is a local address.

## Tests

```bash
npm test
```

```bash
npm run typecheck
```
