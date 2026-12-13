# The Curb Appeal API

**Status: built and tested locally (2026-12-12). Not yet running on a Cloudflare account.**
Setup steps are in DEPLOY.md. This file describes what the API does and why.

## What it's for

1. **Public leaderboards:** the buildings, neighborhoods and building types players approve most.
2. **A team-only view for BuildSD:** every building's approvals, denials and matches, to help
   pick future stories.
3. **Saved progress for signed-in players:** a portfolio that follows its owner from phone to
   laptop.

Playing never needs an account, and the game works with no API at all: swipes wait on the
device and the leaderboards button simply isn't there. Nothing in the tallies identifies a person.

## How it runs

- A **Cloudflare Pages Function** answers everything under `/api/` on the site's own address, so
  there are no cross-site requests. `functions/api/[[path]].ts` is five lines; all the logic is in
  `worker/`, as a plain `(request, env, ctx)` handler that uses only web standards.
  `public/_routes.json` sends only `/api/*` and `/b/*` to Functions, so serving the site itself
  never uses a Function request. (`/b/<building id>` is the small page a shared link points at;
  it reads no database and is described in DEPLOY.md, "Links to one building".)
- **Cloudflare D1** (SQLite) stores everything. The tables create themselves on the first
  request; there is no migration step.
- Without a database and a secret of at least 16 characters, every route answers
  `503 {"error":"not-configured"}` and stores nothing.

Pages Functions were chosen over a standalone Worker because a Pages site can sit on
`curb-appeal.buildsd.org` with one DNS record, wherever buildsd.org's DNS is managed. A Worker
on a custom domain needs the buildsd.org zone in the same Cloudflare account. The handler would
run unchanged as a Worker if that's ever wanted (a Worker adds timed jobs and a built-in rate
limiter, which Pages Functions don't have).

## Who a "player" is

Every stored row is keyed by `HMAC-SHA256("<kind>:<id>", HASH_SECRET)`, never by the id itself:

- **Signed out:** `device:<random id>`. The app makes the id with `crypto.randomUUID()` on first
  use and keeps it in `localStorage` (`curb-appeal:device`). It is tied to nothing else.
- **Signed in:** `account:<Firebase user id>`, when the request carries a valid sign-in token.

Without `HASH_SECRET` nobody can turn a stored hash back into an id, or test a guess.
**Never change `HASH_SECRET` once the site is live:** every player would look new, so that day's
limits would start over and signed-in players' saved portfolios could no longer be found.

## Routes

Errors are JSON: `{"error": "<code>"}` with codes `bad-request` (400), `sign-in-required` (401),
`not-found` (404), `method-not-allowed` (405), `too-large` (413), `server-error` (500),
`not-configured` (503).

### `POST /api/swipes`

```json
{
  "device": "3f1c0a52-9d1e-4c7b-8a55-0e6f2b9d4c11",
  "events": [
    { "building": "jacaranda-flats", "direction": "approve", "matched": true, "day": "2026-12-12" },
    { "building": "lorem-lofts", "direction": "deny", "matched": false, "day": "2026-12-12" }
  ]
}
```

Response: `{ "accepted": 2 }`, the number of swipes that were new. Safe to repeat: a swipe
already stored is ignored, so a retry never counts twice.

**Second thoughts.** The game lets a player take back their last denial once a day and decide
that building again (`undo()` in `src/game/game.ts`). So there is one exception to "already
stored is ignored": an approval replaces the same player's denial of the same building on the
same day, and the building's count for that day moves from denials to approvals (a second
database trigger does it, in the same transaction). It counts in `accepted`. It never goes the
other way, so an approval can't be withdrawn or sent again to try for a match. The replaced
swipe keeps its place among the day's 40; the approval still has to fit under the day's 10. The
server doesn't check that it happens only once a day: within those limits a client gains
nothing by doing it more often.

- At most 50 events and 16 KB per request.
- An event is dropped quietly if its building isn't in the current list, its direction isn't
  `approve` or `deny`, or its day is more than one day from San Diego's date.
- One swipe per player, building and day. At most 40 swipes a day per player, of which at most
  10 approvals: the game's own limits (`DAILY_SEEN`, `DAILY_APPROVALS` in `src/game/game.ts`).
  The limits are part of the SQL insert itself, so two requests arriving together can't slip
  past them.
- With a valid sign-in token the swipes count under the account, so the limits hold across all
  of a player's devices. With no token, or one that fails a check, they count by device.

The app queues swipes on the device and sends them once 5 are waiting, when the app is hidden
or closed, and at the next launch (`src/api/outbox.ts`, `src/api/sender.ts`).

### `GET /api/leaderboard?period=week|month|all&which=current|previous`

Weeks run Monday to Sunday and months are calendar months, by San Diego's date. `which=previous`
is last week's or last month's final result, for "winner of the week" posts. Defaults: this week.

```json
{
  "period": "week",
  "which": "current",
  "from": "2026-12-07",
  "to": "2026-12-13",
  "updated": "2026-12-12T20:00:00.000Z",
  "minSwipes": 20,
  "buildings": [{ "building": "jacaranda-flats", "approvals": 32 }],
  "neighborhoods": [{ "neighborhood": "North Park", "approvals": 32 }],
  "landUses": [{ "landUse": "residential", "approvals": 77 }]
}
```

What is and isn't in it (see Decisions 1 and 4):

- Approvals, with each list in ranked order (best first). **No denial counts, swipe counts,
  match counts or scores.** The score that orders a list stays on the server: with approvals and
  a score for every building type, anyone could work out the site-wide average, then each listed
  entry's swipe count, and from that its denials.
- At most the top 10 buildings and the top 5 neighborhoods.
- A building or neighborhood is listed only if it has at least 20 swipes in the period, at
  least one approval, and is approved **at least as often as the site-wide average**. So the
  board is never the whole ranking, however few buildings there are.
- Building types are all listed. They are six broad categories, not anyone's project.

Computed boards are kept in the database: 10 minutes for a period in progress and for all time,
1 hour for a finished period. However many people look, the totals are recounted at most once per
interval. Browsers may reuse a reply for half that long.

### `GET /api/team-stats?period=...&which=...` (BuildSD team only)

Every building swiped in the period with its approvals, denials and matches, plus day-by-day
totals (the last 90 days at most for all time). Buildings since retired are included.

```json
{
  "period": "week", "which": "current", "from": "2026-12-07", "to": "2026-12-13",
  "updated": "2026-12-12T20:00:00.000Z",
  "buildings": [{ "building": "jacaranda-flats", "approvals": 32, "denials": 9, "matches": 14 }],
  "days": [{ "day": "2026-12-12", "approvals": 146, "denials": 259, "matches": 51 }]
}
```

Who gets in: a signed-in BuildSD account whose Firebase user id is in `TEAM_UIDS`, or whose email
is in `TEAM_EMAILS` **and** is verified by Firebase. Everyone else, signed in or not, gets the
same `404` as an address that doesn't exist. Until `FIREBASE_PROJECT_ID` and a team list are both
set, nobody gets in. Replies are never cached.

In the app, a "Team stats" row appears on the You page only after the API has said yes for
the signed-in account.

### `/api/progress` (signed-in players)

All three need a valid sign-in token; otherwise `401`.

- `GET` returns `{ "progress": <game state or null>, "epoch": 0 }`.
- `PUT` with `{ "progress": <game state>, "epoch": <number or null> }` merges the device's game
  into the account's and returns `{ "progress": ..., "epoch": ..., "replaced": false }`.
- `DELETE` empties the account's saved game and returns `{ "progress": null, "epoch": <new> }`.
- `PUT` may also carry `"profile"`, the device's dating profile record, and `GET` and `PUT`
  replies carry the account's `"profile"` when it has one. See "The dating profile" below.

**Merging** uses `mergeProgress` in `src/game/merge.ts`, the same code the app runs: matches are
the union (earliest match date kept); today's swipes are the union, capped at the daily limits,
approvals first; all-time totals take the larger of each; the streak comes from the device that
swiped most recently, and its record (`best`, the longest streak so far, kept only while it is
longer than the streak running) is the larger of the two. Saving twice, or from two devices in
either order, ends in the same place.
The save also carries today's last swipe and today's undo, so the one undo a day is one for the
player, not one per device, and a building brought back on the phone is waiting on the laptop
too. Because all-time totals only ever go up, a denial that was taken back stays in the
all-time denied count.

**What is accepted:** the server rebuilds the save from the fields the game uses, so nothing else
can be stored. Ids of buildings that have never shipped (`src/data/building-ids.json`) are
dropped, which also bounds how big a save can get. At most 64 KB per request. A save whose date
is more than a day from San Diego's is refused.

**Resets and the epoch.** Without care, "Reset progress" on a phone would be undone by the laptop
at its next sync, because the laptop still has the old portfolio and merging keeps everything.
So each account has an *epoch*, a counter that `DELETE` increases. Each device remembers the
epoch it last saw and sends it with every save. A device that is behind has its copy thrown away:
the reply says `"replaced": true` and the device shows the account's state instead of merging.
A device syncing for the first time sends `null` and is always merged.

**One device, two accounts.** Progress made signed out joins the first account to sign in. After
that the device follows whichever account is signed in: a different account's game replaces
what's shown (a `GET`, not a `PUT`), so two people's portfolios never mix.

**When the app syncs** (`src/api/useProgressSync.ts`): at sign-in or launch, 15 seconds after the
last swipe, at once when the app is hidden, when coming back after 5 minutes away, and a minute
after a failed try.

**The dating profile** (`src/game/profile.ts`) is saved with the game but stands apart from it:
its own table, no epoch, and a reset leaves it alone.

- The record is the profile's avatar, three prompt answers and "looking for" choices, all picked
  from lists, plus the time of the last edit. **The name is never sent.** It is the one thing a
  player types, so it stays on the device, and a profile arriving on a new device shows as
  "Anonymous admirer" until a name is typed there.
- **The newer edit wins.** The server keeps whichever record has the later time, the account's
  or the device's, and replies with it; the device does the same with the reply. A time later
  than the server's clock is pulled back to it, so a phone with a wrong clock can't win every
  disagreement from then on.
- **A deletion is an edit.** Deleting a profile leaves `{ "deleted": true, "updatedAt": ... }`,
  which removes the profile from the player's other devices unless one of them has edited it
  since.
- The server checks the record with the same code the app uses (`parseProfileRecord`) and
  rebuilds it from the known fields, so nothing else can be stored. A record that doesn't check
  out refuses the whole save with `400`.

## Sign-in tokens

Signed-in players send their Firebase ID token: `Authorization: Bearer <token>`. The app gets it
from Firebase, which refreshes it hourly. `worker/verifyIdToken.ts` checks it with Web Crypto;
no Firebase Admin SDK, service account or extra library is needed:

- Signature: RS256, against Google's public keys at
  `https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com`,
  kept for as long as the reply's `Cache-Control` says. A token naming a key the server hasn't
  seen makes it fetch the keys again, at most once a minute.
- `aud` is `FIREBASE_PROJECT_ID` and `iss` is `https://securetoken.google.com/<project id>`.
- `exp` is in the future; `iat` and `auth_time` are in the past (30 seconds of clock difference
  allowed); `sub`, the user id, is 1 to 128 characters.

Curb Appeal stores nothing in BuildSD's own Firebase project, so it can't affect buildsd.org.

## What is stored

```sql
-- One row per player, building and day. Deleted after 30 days.
swipes (player_hash, day, building_id, direction, matched,  PRIMARY KEY (player_hash, day, building_id))
-- Counts per building and day. Kept for good. Leaderboards and team stats read only this.
daily_totals (day, building_id, approvals, denials, matches,  PRIMARY KEY (day, building_id))
-- A signed-in player's saved game. state is NULL after a reset; the row stays to carry the epoch.
progress (player_hash PRIMARY KEY, state, epoch, updated)
-- A signed-in player's dating profile: list picks only, or a note that it was deleted.
profiles (player_hash PRIMARY KEY, record, updated_at)
-- Housekeeping: the date of the last cleanup, and computed leaderboards.
meta (key, value)      cache (key, body, expires)
```

- `daily_totals` is kept in step by database triggers, in the same transaction as each insert
  into `swipes` (and each denial replaced by an approval). There is no nightly roll-up to fail
  or fall behind.
- Raw swipes older than 30 days are deleted after the first swipe request of each day (Pages
  Functions can't run on a timer). They're only needed to enforce the daily limits and skip
  repeats.
- `progress.state` is the game state the app already keeps on the device: building ids, dates,
  counts. No name, email or account id.
- `profiles.record` holds ids of an avatar, prompt answers and preferences from the game's own
  lists, and a time. The profile's name is not in it.
- **Not stored anywhere:** device ids, account ids, emails, IP addresses, user agents, cookies,
  locations, or anything typed by players. The full local run in "How it was checked" ends by
  searching the database files for the test account's id and email and for the device ids; none
  appear.

## Ranking

Approvals are limited to 10 a day and denials are free, so the two don't mean the same thing.
An approval says "this was one of my picks today". A denial often just means "not a top pick
today", not dislike. Expect approval rates of about 25% or less, and read the team view's denial
counts with that in mind (the team page says so too). The game shows each player the buildings
they haven't seen first, which spreads swipes evenly across buildings.

A building with 1 approval out of 1 swipe shouldn't outrank one with 400 out of 500. The order
of each board comes from a score that is never sent in a reply: a smoothed approval rate, where every entry starts with 5 swipes at the site-wide average:

```
score = (approvals + 5 × site_average) / (swipes + 5)
```

## Limits and abuse

- **Per player:** the daily limits above, enforced in the database.
- **Per request:** 50 events and 16 KB for swipes; 64 KB for a save.
- **Made-up devices:** device ids are free, so a script could invent players. Each one adds at
  most 10 approvals a day and one swipe per building, and nothing here is worth much to cheat.
  If it ever happens: a Cloudflare rate-limiting rule on `/api/` for the site's address (the
  free plan allows one rule, by IP), then Cloudflare Turnstile on a device's first request.
- **Cloudflare's free plan** covers 100,000 Function requests, 5 million database rows read and
  100,000 rows written a day. A swipe writes two rows, so the write limit is the one that
  matters: roughly 1,000 players using all 40 of their swipes in a day, or a few thousand
  typical ones (an estimate, not measured). Past a limit the API fails until the next day, the
  game carries on, and swipes wait on the device. The paid Workers plan lifts it.

## Settings

Set in the Cloudflare Pages project (DEPLOY.md has the steps):

| Name | What it is |
|---|---|
| `DB` | The D1 database binding. |
| `HASH_SECRET` | A long random secret (16+ characters). Set once, never change. |
| `FIREBASE_PROJECT_ID` | BuildSD's Firebase project id. Without it nobody counts as signed in: swipes count by device, and saved progress and team stats are off. |
| `TEAM_EMAILS` | Comma-separated emails of accounts that may see team stats. |
| `TEAM_UIDS` | Comma-separated Firebase user ids, as an alternative to emails. |

The app side has one switch: build with `VITE_API=off` for a host that only serves files. The app
then sends nothing and has no leaderboards.

## Decisions

1. **No public "most denied" board** (owner, 2026-12-12). These are real projects and real
   developers, and a public "most hated" list could read as BuildSD taking sides. Denials appear
   only in the team view.
2. **Weekly and monthly leaderboards**, plus all time (owner, 2026-12-12).
3. **Raw swipes are kept 30 days**, then deleted; daily totals are kept (owner, 2026-12-12).
   Unlike dating apps, which keep each person's swipes for as long as the account exists, nothing
   here builds a history of what one person liked.
4. **Public boards never show the bottom of a ranking** (made while building, to honour
   decision 1 in the data as well as on the page). The reply carries no denial counts and lists
   only above-average buildings and neighborhoods. Found by running the app with 10 sample
   buildings, where a plain top 10 was the whole ranking and its last row had 0 approvals.
5. **Team stats use BuildSD sign-in and a team list**, not Cloudflare Access as first sketched
   (made while building). It needs no extra Cloudflare product, and the team already has BuildSD
   accounts.
6. **Saved progress is deleted by "Reset progress"**, on every device (made while building). The
   anonymous swipe rows stay until they expire at 30 days: deleting them would hand the player
   that day's limits again.

## How it was checked

- **Unit tests** (`worker/*.test.ts`) run every route against a real local D1, the same SQLite
  engine Cloudflare runs, started in-process by Miniflare. Sign-in tokens are signed by key
  pairs made in the test. `worker/sync.test.ts` runs the app's own sync code against the real
  handler: one account, a phone and a laptop.
- **Browser checks** (`npm run e2e`) answer the API and Firebase themselves and cover the
  screens, layout and accessibility.
- **A full local run** on 2026-12-12: the built app in a real browser against
  `wrangler pages dev` (Cloudflare's local runtime) with a local D1. 40 made-up devices swiped
  every building; then one player swiped, opened the leaderboards, signed in on a "phone",
  opened team stats, signed in on a "laptop", matched there, and reset. 19 of 19 checks passed.
  For that run a scratch copy of the Function trusted a local test key instead of Google's;
  Firebase's sign-in requests were answered by the test.
- **Not checked yet:** anything on a real Cloudflare account, and sign-in with a real BuildSD
  account. The key reader was run once against Google's live key endpoint and read it correctly.

## Code map

| File | What's in it |
|---|---|
| `functions/api/[[path]].ts` | The Pages Function: hands every `/api/` request to `worker/api.ts`. |
| `worker/api.ts` | Routes, settings, request size limits. |
| `worker/swipes.ts` | Checking and storing swipes; the daily cleanup. |
| `worker/leaderboard.ts` | Periods, scoring, ranking, the cached reply. |
| `worker/team.ts` | The team list rule and team stats. |
| `worker/progress.ts` | Checking, merging, saving and resetting a player's progress. |
| `worker/verifyIdToken.ts` | Sign-in token checks and Google's keys. |
| `worker/db.ts`, `hash.ts`, `time.ts` | The schema, player hashes, San Diego dates. |
| `worker/testDb.ts`, `testTokens.ts` | Test helpers: a local D1, and made-up sign-in tokens. |
| `src/api/` | The app's side: the swipe queue and sender, the leaderboard and team loaders, progress sync. |

Local development: `npm run build && npm run api` serves the built site and the API together at
`http://localhost:8788` with a local database (in `.wrangler/`, ignored by git). With that
running, `npm run dev` forwards `/api` to it.

## Later: live AI chat with matches

Not designed yet. The chat in the game today is pre-written lines kept on the device
(`src/data/chatLines.ts`) and uses no API. A live AI chat would be one more route here: `/api/chat` calling the Claude API with the
key kept as a secret, a monthly spend cap set in the Claude Console, and a per-player daily
message limit stored in D1 alongside the swipes.
