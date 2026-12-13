# How Curb Appeal is put together

A map of what is built, for people and agents new to the repo. Details live in the documents
linked from each part. Keep this file current when a part is added or moved.

```mermaid
flowchart LR
  subgraph repo["GitHub repo"]
    src["src/ (the game)"]
    data["src/data/buildings.json"]
    worker["worker/ + functions/ (the API)"]
    checks["checks on every pull request"]
  end

  subgraph cf["Cloudflare Pages"]
    files["static files: page, scripts, fonts, building list"]
    fn["Pages Functions: /api/* and /b/building-id"]
    d1[("D1 database")]
  end

  subgraph phone["Player's browser"]
    ui["screens (src/components)"]
    rules["game rules (src/game)"]
    store[("saved on the device")]
    sw["service worker: works offline"]
    outbox["swipe outbox (src/api)"]
  end

  firebase["BuildSD's Firebase sign-in"]

  src --> checks
  repo -- "build and deploy" --> cf
  files --> ui
  sw -. "keeps a copy of" .-> files
  ui --> rules --> store
  rules --> outbox -- "anonymous swipes" --> fn
  ui -- "leaderboards" --> fn
  ui -. "optional sign-in" .-> firebase
  ui -- "signed in: progress and profile" --> fn
  fn --> d1
  fn -. "checks sign-in tokens" .-> firebase
```

## The game (`src/`)

A single page built with Vite, React and TypeScript. It needs no server to play: the building
list is a file, the rules run in the browser, and progress is saved on the device.

| Part | Where | What it does |
| --- | --- | --- |
| Game rules | `src/game/` | Pure functions: the daily limits, the deck's order, matches, streaks, undo, the player's profile and what suits it, merging progress from two devices. No React, no browser. |
| Screens | `src/components/`, `src/App.tsx` | The deck, profile and match sheets, Portfolio, Leaderboards, You, the intro. Only the deck and the tab bar are in the main script; the rest loads on demand (`lazyPage` for pages, `lazyOverlay` for sheets), fetched as soon as the deck is up. |
| Buildings | `src/data/` | `buildings.json` (the real list), its checks, the import tool's rules, and `building-ids.json` (ids are permanent). See IMPORTING.md and CONTENT-GUIDE.md. |
| Saving | `src/game/storage.ts` | Everything goes through a small key-value interface, so tests use memory and the game uses the device's storage. |
| Sharing | `src/share/` | Share images drawn on a canvas, links to one building, the share sheet with a copy fallback. |
| Sound | `src/sound/` | Short sounds made in the browser (no audio files), with a switch on the You page. |
| Install and offline | `src/install/`, `public/sw.js` | Add to home screen, and a service worker that keeps every file for offline play. |
| Back button | `src/back/` | One browser history step per open sheet or page, so Back closes it. Off inside a frame. |
| Accounts | `src/auth/` | Optional sign-in with a BuildSD account. Firebase loads only when someone signs in. See ACCOUNTS.md. |
| Talking to the API | `src/api/` | The swipe outbox, the leaderboards, team stats and progress sync. The game works without any of it. |

## The API (`worker/`, `functions/`)

Cloudflare Pages Functions in front of a D1 database. API.md is the full description.

- `POST /api/swipes`: anonymous swipes in small batches, capped per device per day.
- `GET /api/leaderboard`: most-approved buildings by week, month or all time. Never denial counts.
- `GET /api/team-stats`: approvals and denials for the BuildSD team only.
- `/api/progress`: a signed-in player's progress and dating profile, merged across devices.
- `/b/<id>`: a small page whose link preview names one building, then opens the game on it.

The game's own page is a plain file with no Function in front of it, so an API fault can't take
the game down. Raw swipes are deleted after 30 days; daily totals are kept.

## Checks

`npm run check-data`, `npm test`, `npm run build` (which also enforces a size budget on the
main script) and `npm run e2e`. The browser checks cover, for every screen in `e2e/screens.ts`:
layout from 260 to 430px wide, larger text sizes, accessibility, and tap-target size; and they
play through the game, offline, with animations on, and in Windows high-contrast mode. GitHub
runs all of them on each pull request. Tests use their own fixed buildings in `src/test/`.

## Not built yet

- Hosting is not set up: DEPLOY.md has the steps (Cloudflare Pages, the database, two settings).
- The real buildings and their photos, and where photos are hosted.
- Live AI chat with matches. The chat today is pre-written lines (`src/data/chatLines.ts`): a week of three
  exchanges a day, kept on the device.
