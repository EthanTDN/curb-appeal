# Swipe tallies and leaderboards: API design

**Status: all open questions answered (2026-12-12). No code yet.** See Decisions: no public
"most denied" board, weekly and monthly leaderboards, 30 days of raw swipes.

## Goal

Count approvals and denials across all players, anonymously, to power:

1. Public leaderboards: most-loved buildings, neighborhoods and building types.
2. A private view for the BuildSD team: what readers respond to, to help pick future stories.

Playing never needs an account. Players who choose to sign in with their BuildSD account (see
ACCOUNTS.md) can also sync their progress; see "Signed-in players" below. Nothing in the tallies
identifies a person.

## Architecture

- **Cloudflare Worker** at `/api/*` on the same domain as the site (Pages Functions or a
  Worker route), so there are no cross-site requests.
- **Cloudflare D1** (SQLite) for storage. The free tier covers this comfortably.
- The app keeps working with no API at all. Tallies are a bonus, never required to play.

## What the app sends

On first launch the app makes a random device id (`crypto.randomUUID()`) and keeps it in
`localStorage`. It isn't tied to anything else and resets if the player clears site data.

Swipes are queued on the device and sent in batches: after every few swipes, when the app goes
to the background, and on the next launch if the player was offline.

### `POST /api/swipes`

```json
{
  "device": "3f1c...-random-uuid",
  "events": [
    { "building": "jacaranda-flats", "direction": "approve", "matched": true, "day": "2026-12-12" },
    { "building": "lorem-lofts", "direction": "deny", "matched": false, "day": "2026-12-12" }
  ]
}
```

Response: `{ "accepted": 2 }`. The call is safe to repeat: duplicates are ignored, so a retry
after a dropped connection never double-counts.

Server checks, silently dropping events that fail:
- `building` is in the current building list (bundled into the Worker at deploy time).
- `direction` is `approve` or `deny`; `day` is within one day of the server's date.
- At most 40 events per device per day, of which at most 10 are approvals. These are the
  game's own limits (`DAILY_SEEN` and `DAILY_APPROVALS` in `src/game/game.ts`), so nobody can
  stuff the ballot from one device.
- At most 50 events per request.

### `GET /api/leaderboard?period=week|month|all&which=current|previous`

- `week`: Monday 00:00 to Sunday 23:59, San Diego time.
- `month`: the calendar month, San Diego time.
- `which=previous` returns last week's or last month's final results, for "winner of the week"
  posts in Discord. The default is `current`, the period in progress.

```json
{
  "period": "week",
  "which": "current",
  "from": "2026-12-07",
  "to": "2026-12-13",
  "updated": "2026-12-12T18:00:00Z",
  "buildings": [{ "building": "the-placeholder", "approvals": 412, "swipes": 530, "score": 0.77 }],
  "neighborhoods": [{ "neighborhood": "North Park", "approvals": 1201, "swipes": 1650, "score": 0.72 }],
  "landUses": [{ "landUse": "mixed-use", "approvals": 2300, "swipes": 3100, "score": 0.74 }]
}
```

Computed with SQL from `daily_totals` (so it works however long raw swipes are kept) and cached
at the edge for 10 minutes, so traffic spikes don't reach D1. A finished period never changes, so
`which=previous` can be cached for a day.

### `GET /api/team-stats` (BuildSD team only)

The same numbers plus denials, match rates and trends over time. **Denials only appear here,
never on a public board.** Protected by Cloudflare
Access (team members sign in with their email), not by anything in the app.

## Data stored

```sql
CREATE TABLE swipes (
  device_hash TEXT NOT NULL,   -- HMAC-SHA256(device id, server secret): the raw id is never stored
  building_id TEXT NOT NULL,
  direction   TEXT NOT NULL CHECK (direction IN ('approve', 'deny')),
  matched     INTEGER NOT NULL DEFAULT 0,
  day         TEXT NOT NULL,   -- YYYY-MM-DD
  PRIMARY KEY (device_hash, building_id, day)
);

CREATE TABLE daily_totals (   -- rolled up nightly and kept; raw swipes are deleted after 30 days
  day TEXT NOT NULL, building_id TEXT NOT NULL,
  approvals INTEGER NOT NULL, denials INTEGER NOT NULL, matches INTEGER NOT NULL,
  PRIMARY KEY (day, building_id)
);
```

Not stored: IP addresses, user agents, cookies, locations, or anything typed by players.

## Ranking

Approvals are limited to 10 a day and denials are free, so the two don't mean the same thing.
An approval says "this was one of my picks today". A denial often just means "not a top pick
today", not dislike. Expect approval rates of about 25% or less, and read the team view's
denial counts with that in mind. The game shows each player the buildings they haven't seen
first, which spreads swipes evenly across buildings.

A building with 1 approval out of 1 swipe shouldn't outrank one with 400 out of 500. Scores use
a smoothed approval rate:

```
score = (approvals + 5 × site_average) / (swipes + 5)
```

Buildings with fewer than 20 swipes in the period are left off public boards.

## Rate limiting and abuse

- Per device: the daily caps (40 events, 10 approvals), checked by the Worker against that
  day's rows before it inserts.
- Per connection: a Cloudflare rate-limiting rule on `/api/swipes` (e.g. 30 requests a minute).
  Handled by Cloudflare at the edge, and the Worker never sees or stores IPs.
- If someone scripts fake devices anyway: add Cloudflare Turnstile (invisible challenge) to
  the first request from a new device. Not needed at launch.

## Signed-in players

Players signed in with a BuildSD account send their Firebase ID token with each request:
`Authorization: Bearer <token>`. The app gets a fresh token from Firebase (`getIdToken()`), so
it's never more than an hour old. Requests without a token work exactly as described above.

### Verifying the token in the Worker

No Firebase Admin SDK, service account or extra library is needed. `worker/verifyIdToken.ts`
already does these checks with Web Crypto (tested, not yet deployed anywhere):

- Signature: RS256, against Google's public keys at
  `https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com`
  (cached for as long as the response's `Cache-Control` says).
- `aud` is BuildSD's Firebase project id, and `iss` is `https://securetoken.google.com/<project id>`.
- `exp` is in the future, `iat` and `auth_time` are in the past (30 seconds of clock difference
  allowed), and `sub` (the user id) is 1 to 128 characters.

A token that fails any check is treated as no token: the request still counts anonymously.

### What changes when signed in

- **Swipes:** stored under `HMAC-SHA256(uid, server secret)` instead of the device hash. The
  daily caps then apply per account across all of a player's devices, which also makes
  ballot stuffing harder. The raw uid and the email are never stored.
- **Progress sync:**
  - `GET /api/progress` returns the saved portfolio and today's swipes, or `{}` if none.
  - `PUT /api/progress` sends the device's progress. The server merges it with what's saved
    (portfolio: union of matches, keeping the earliest match date; today's swipes: union, capped
    at the daily limits, approvals first; older days dropped; all-time totals: the larger of each; streak: from the
    most recent swipe) and returns the merged result, which the device keeps.
  - `DELETE /api/progress` deletes everything stored for the account, for players who want out.

  The merge rules are `mergeProgress` in `src/game/merge.ts`, shared by the app and the Worker so
  both agree. The order of syncs doesn't matter and repeating one changes nothing.

```sql
CREATE TABLE progress (
  account_hash TEXT PRIMARY KEY,  -- HMAC-SHA256(uid, server secret)
  data         TEXT NOT NULL,     -- JSON game state: matches, today's swipes, totals, streak
  updated_at   TEXT NOT NULL
);
```

Curb Appeal stores nothing in BuildSD's own Firebase project (no Firestore writes), so it can't
affect buildsd.org.

## Decisions

1. **No public "most denied" board** (decided 2026-12-12). These are real projects and real
   developers, and a public "most hated" list could read as BuildSD taking sides. Denials stay in
   the team view.
2. **Weekly and monthly leaderboards** (decided 2026-12-12), plus all-time. The leaderboards page
   gets Week / Month / All time tabs.

3. **Raw swipes are kept for 30 days** (decided 2026-12-12), then a nightly job deletes them
   once they're in `daily_totals`. They're only needed to enforce today's limit, skip duplicates,
   and rebuild the totals if a bug is found. Daily totals cover every leaderboard and the team view,
   and are kept. Unlike dating apps, which keep each person's swipes for as long as the account
   exists, nothing here builds a history of what one person liked.

## Open questions for you

None right now.

## Later: chatting with matches

Out of scope here, but it would use the same Worker: a `/api/chat` endpoint calling the Claude
API with the key kept as a Worker secret, a monthly spend cap set in the Claude Console, and a
per-device daily message limit stored in D1 alongside the swipes. Design it once the tallies are live.
