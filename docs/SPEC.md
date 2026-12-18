# Climbing weekend app: spec

A private web app for one climbing weekend at three crags near Lonavala. Teams log climbs from their phones at the crag and a leaderboard updates. Agreed with Sahil on 18 December 2026. The screens are in `docs/design/`, and they are approved.

## 1. Decisions

| Topic | Decision |
|---|---|
| Format | One weekend event |
| Scoring unit | Individuals score, and each belongs to a team. Team score is the sum of its climbers |
| Repeats | Allowed. A climber's best 3 ascents of a route count |
| Verification | Trust. No belayer name, no approval step |
| Organiser | Sahil only, for now |
| Sign-in | A generated code per person, sent as a WhatsApp link |
| Fees | None |
| Visibility | Every page needs sign-in. Everyone signed in can see names, climbs and check-ins |
| SOS | Out of scope |
| Hosting | Vercel and Supabase, both in Mumbai |

Open items: event name, dates, climbers, about five more routes, original crag photos, and a photo and line for Fearless. The app must run without them. All of these are editable data, never hard-coded.

## 2. Scoring

### Points per grade (sport)

| Grade | Lead | Top-rope or followed | Onsight bonus (lead only) |
|---|---|---|---|
| 5a | 6 | 3.5 | 2 |
| 5b | 8 | 4.5 | 2.5 |
| 5b+ | 9 | 5.25 | 2.75 |
| 5c | 10 | 6 | 3 |
| 5c+ | 11 | 6.5 | 3.5 |
| 6a | 12 | 7 | 4 |
| 6a+ | 13 | 7.75 | 4.25 |
| 6b | 14 | 8.5 | 4.5 |
| 6b/b+ | 14.5 | 8.75 | 4.5 |
| 6b+ | 15 | 9 | 4.75 |
| 6c | 16 | 9.5 | 5 |
| 6c+ | 17 | 10.25 | 5.25 |
| 7a | 18 | 11 | 5.5 |

### One ascent of a single-pitch route

- Lead: lead points, plus the onsight bonus if it was an onsight.
- Top-rope: top-rope points. With one rest or fall: half.
- Multiply by the crag multiplier (all start at 1).
- A lead with a fall or a hang, or a top-rope with more than one rest, is not logged until it is done clean.

### One ascent of a multi-pitch route

- Each pitch is one of: led, onsight (led first go), followed, one rest (followed, half points), on gear (pulled on draws, 0 points), or not climbed.
- Add up the pitches, then multiply by the number of pitches climbed: 1 = x1, 2 = x1.5, 3 = x1.5, 4 = x1.75, 5 or more = x2. A pitch done on gear scores 0 but counts in that number.
- Multiply by the crag multiplier.
- A partial climb is allowed and scores only the pitches climbed.

### Laps and the cap

- A single-pitch log has a laps stepper from 1 to 3. Each lap is one ascent. A rest applies to every lap in that log.
- Per climber, per route, across the whole event: only the 3 highest-scoring ascents count. Extra ones are saved and shown as "over the cap, 0 points", never refused, because they may arrive late from an offline phone.
- The onsight bonus counts only on the climber's earliest ascent of that route (by climbed-at time, ignoring removed climbs), and on one lap only. Elsewhere ignore the bonus and show a short note.

### Totals and ranks

- Round each ascent to 2 decimals. Show no trailing zeros.
- Sort by points, then by number of different routes done. If both match, share the rank.
- "Routes done" counts different open routes with at least one ascent that is not removed.
- Compute scores on the server from the stored climbs. Never store a total as the source of truth. Any change to a route, grade or multiplier rescores everything.
- The phone may preview points with the same shared function, and the server's answer wins.

`seed/score-tests.json` holds 21 worked cases. Each is one climber on one route, with that climber's logs in time order. `pitches` lists pitch 1 first. All must pass.

## 3. Screens

Match the numbered `.png` pictures in `docs/design/`. The `.dc.html` file with the same name holds exact sizes, colours and wording. They are design files for reference: rebuild them as normal components, don't import them.

1. **Sign in:** one code field. Names, scores and places in all the designs are samples.
2. **Wall:** crag tabs, the photo panned sideways, route lines drawn in SVG over it. White is to do, yellow is done by me, blue is selected. Tap a number or line to select. The top-right icon switches to a compact list. A route with no line yet (such as Fearless) appears only in the list. Closed routes can be read but not logged.
3. **Log a climb:** single-pitch. One person logs for any of their own teammates. The signed-in climber starts on Lead.
4. **Log pitches:** multi-pitch. Pick a style, then tap pitches. Pitch 5 is at the top. "Swap leads" alternates the first two climbers.
5. **After you log:** points, who was passed and the new rank, Undo, and Share. Share makes an image on the phone and opens the share sheet, with download as the fallback. Only claim a pass or rank change if it happened.
6. **Leaderboard:** Teams and Climbers, with each team's last check-in and a Check in button.
7. **Check in:** place, optional note, arrived or left. Never affects the score. No GPS.
8. **My climbs:** routes done, tiles per route, biggest points left, my climbs with Edit and Remove. Organisers also see a link to Organise.
9. **Organise:** logging state, lock and reopen, export, dates and name.
10. **People and codes:** teams, climbers, issue a code, send it by WhatsApp.
11. **Routes and scoring:** crag multiplier, open or close routes, add and edit routes, points per grade, replace a wall photo, draw a route line by tapping points on the photo.
12. **Fix climbs:** every climb, newest first, with edit, remove and put back.

### Look

- Barlow Condensed 700 for headings and numbers, Barlow 500 to 700 for the rest.
- Ink `#14171a`, white, yellow `#e4ff3a`, blue `#2349e0`, grey text `#4d565e`, hairline `#d9dde0`.
- Made for bright sun and one hand: light theme only, text contrast at least 4.5:1, touch targets at least 44 px, main actions at the bottom.
- Phone first, 360 px and up. On wider screens, centre a phone-width column. The wall may go wider.
- Wording is plain English in sentence case.

## 4. Sign-in and permissions

- Codes are 8 characters shown as `K7MQ-4XPT`, from an alphabet without 0, O, 1, I or L. Use a secure random source. Ignore case, spaces and the dash on entry.
- Store only an HMAC-SHA256 of the code, keyed with a server secret. A code is shown once, when issued. "New code" and "Resend" both make a fresh one and cancel the old code and that person's sessions. Until then a code works any number of times, on any phone.
- The link is `/join#CODE`. The fragment keeps the code out of server logs and link previews. The page clears it from the address bar, then shows "Sign in as Asha" with a button.
- "Send code" opens `https://wa.me/?text=...` with a short message. Sahil picks the contact. Don't store phone numbers or emails.
- Sessions: a random token in an httpOnly, Secure, SameSite=Lax cookie, stored hashed, lasting 60 days.
- Limit code attempts to 10 per IP address in 10 minutes, counted in the database.
- The first organiser is made by a command-line script that prints one code. There is no public sign-up.

| Action | Climber | Organiser |
|---|---|---|
| Read everything | Yes | Yes |
| Log, edit, remove or restore own team's climbs, while logging is open | Yes | Any team |
| Check in own team | Yes | Any team |
| People, codes, routes, scoring, lock, export | No | Yes |

Check every permission on the server, for every request.

## 5. Data

Postgres on Supabase. Use UUID keys and `timestamptz`. Show times in Asia/Kolkata.

- `events`: name, starts_on, ends_on, logging_deadline, locked_at, scoring (JSON: grade table, pitch multipliers, rest factor, lap cap)
- `teams`: event, name
- `climbers`: event, team (nullable), name, role (climber or organiser), code_hash, code_issued_at, code_used_at
- `sessions`: climber, token_hash, expires_at
- `sign_in_attempts`: ip_hash, at
- `crags`: event, name, sort_order, multiplier, photo_path
- `routes`: crag, number, name, length_m, bolts, stars, note, warning, is_open, line (JSON points from 0 to 1), bolt_points, tag (number label position)
- `pitches`: route, number, grade. A single-pitch route has one row
- `climbs`: event, team, route, logged_by, climbed_at, note, client_id (unique), removed_at, removed_by
- `climb_results`: climb, climber, laps, style, onsight, rested. Style is empty for multi-pitch
- `pitch_results`: climb_result, pitch, kind
- `checkins`: team, climber, place, direction, note, at, client_id (unique)
- `audit_log`: climber, action, entity, before and after (JSON), at

Rules:
- The phone only talks to our own Next.js server, never to Supabase. Indian networks blocked Supabase's domain for about a week in early 2026, and server-side calls avoid that.
- Turn on row level security for every table with no policies, so the public key can read nothing. Only the server uses the secret key.
- Removing a climb sets `removed_at`. Never delete climbs.
- Write a climb with its results in one transaction, through a database function.
- A climber with climbs can't be deleted, only renamed or moved. A team's score is the sum of its current climbers, so moving someone takes their points along.

## 6. Live updates and no signal

- The leaderboard refetches every 20 seconds while visible, and when the tab returns. No realtime connection.
- The app is an installable PWA. A service worker caches the app shell, wall photos and last known data, so the wall and log screens open with no signal.
- Climbs, edits, removals and check-ins are written to an IndexedDB outbox first, then sent. Each carries a client-made UUID as an idempotency key, so a retry never saves twice.
- Retry on reconnect, on return to the tab, and after 5, 10, 20, 40 and 60 seconds. Show "1 climb waiting to send", with Try again and Discard. Never show a waiting climb as saved on the server. If the server refuses one, show why and keep it until the person discards it.
- Undo on a climb that is still waiting just drops it from the outbox.

### Deadline and lock

- Logging closes at `logging_deadline`. A climb made before the deadline but sent late is accepted for 3 hours, unless the organiser has locked the results.
- The lock is final for everyone until the organiser reopens it.

## 7. Seed data

- `seed/routes.json`: 3 crags and 20 routes, with grades, pitches, hazards, and lines as fractions of the photo. Fearless is closed and has no line.
- Some lines have one or two fewer bolt points than the route's bolt count, because not every bolt could be read from the screenshots. Use the count in the text and the points only for drawing.
- `seed/scoring.json`: the table above.
- `public/walls/`: wall photos cleaned up from screenshots. Placeholders until the originals arrive.
- Duke's Nose Classic uses the right-hand line. Its pitch 5 is listed as grade 5 and priced as 5a.
- Seed no people. For development, offer a separate script with obviously fake teams that refuses to run in production.

## 8. Running it

- Next.js (App Router) and TypeScript on Vercel, function region Mumbai (`bom1`). Supabase project in Mumbai.
- Environment variables: `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `CODE_PEPPER`, `CRON_SECRET`, `APP_URL`. Commit an `.env.example` with no values.
- Migrations are SQL files in the repo.
- Free Supabase projects pause after a week without use. Add a daily Vercel cron job that runs one small query, protected by `CRON_SECRET`. Still check the project is awake before the event.
- Export: climbs as CSV, guarding against spreadsheet formulas, and everything as JSON.
- Ask search engines not to index the site.

## 9. Build phases

1. **Core:** schema, seed, sign-in, wall, both log screens, scoring with tests, My climbs. Deployed and usable by Sahil alone.
2. **Weekend:** teams, leaderboard, check-in, share image, offline outbox and PWA.
3. **Organiser:** people and codes, routes and scoring, line drawing, fix climbs, lock, export.
4. **Trial:** fixes from a day at a crag with one or two friends.

Phase 1 is done when, on an iPhone, Sahil can open his link, sign in, log Godfather, see 14 points, log Duke's Nose by pitch, undo a climb, and all the scoring tests pass.
