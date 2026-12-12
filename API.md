# Swipe tallies and leaderboards: API design

**Status: proposal for a human to approve. No code yet.**

## Goal

Count approvals and denials across all players, anonymously, to power:

1. Public leaderboards: most-loved buildings, neighborhoods and building types.
2. A private view for the BuildSD team: what readers respond to, to help pick future stories.

Players never sign in, and nothing collected identifies a person.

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
- At most 10 events per device per day, the same as the game's limit, so nobody can stuff
  the ballot from one device.
- At most 50 events per request.

### `GET /api/leaderboard?period=week|all`

```json
{
  "period": "week",
  "updated": "2026-12-12T18:00:00Z",
  "buildings": [{ "building": "the-placeholder", "approvals": 412, "swipes": 530, "score": 0.77 }],
  "neighborhoods": [{ "neighborhood": "North Park", "approvals": 1201, "swipes": 1650, "score": 0.72 }],
  "landUses": [{ "landUse": "mixed-use", "approvals": 2300, "swipes": 3100, "score": 0.74 }]
}
```

Computed with SQL and cached at the edge for 10 minutes, so traffic spikes don't reach D1.

### `GET /api/team-stats` (BuildSD team only)

The same numbers plus denials, match rates and trends over time. Protected by Cloudflare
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

CREATE TABLE daily_totals (   -- rolled up nightly; raw swipes older than 90 days are deleted
  day TEXT NOT NULL, building_id TEXT NOT NULL,
  approvals INTEGER NOT NULL, denials INTEGER NOT NULL, matches INTEGER NOT NULL,
  PRIMARY KEY (day, building_id)
);
```

Not stored: IP addresses, user agents, cookies, locations, or anything typed by players.

## Ranking

A building with 1 approval out of 1 swipe shouldn't outrank one with 400 out of 500. Scores use
a smoothed approval rate:

```
score = (approvals + 5 × site_average) / (swipes + 5)
```

Buildings with fewer than 20 swipes in the period are left off public boards.

## Rate limiting and abuse

- Per device: the 10-per-day cap, enforced by the database.
- Per connection: a Cloudflare rate-limiting rule on `/api/swipes` (e.g. 30 requests a minute).
  Handled by Cloudflare at the edge, and the Worker never sees or stores IPs.
- If someone scripts fake devices anyway: add Cloudflare Turnstile (invisible challenge) to
  the first request from a new device. Not needed at launch.

## Open questions for you

1. **Public "most denied" board?** Recommendation: no. These are real projects and real
   developers, and a public "most hated" list could read as BuildSD taking sides. Keep denials
   in the team view.
2. **Retention:** is 90 days of raw swipes right, or should only daily totals be kept?
3. **Period:** weekly boards (fresh, good for Discord posts) or monthly?

## Later: chatting with matches

Out of scope here, but it would use the same Worker: a `/api/chat` endpoint calling the Claude
API with the key kept as a Worker secret, a monthly spend cap set in the Claude Console, and a
per-device daily message limit stored in D1 alongside the swipes. Design it once the tallies are live.
