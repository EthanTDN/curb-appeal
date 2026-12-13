# Log

Agents append an entry after each session: date, task, what was done, notes for next time.

## 2026-12-12: T001-T010, first playable prototype (Claude, interactive session)
- Vite + React + TypeScript + Vitest. Game rules are pure functions in src/game/ (daily limit
  of 10 swipes resetting at local midnight, deck shuffled per day, match chance by rarity,
  matches never shown again, denied buildings return on later days). Saved in localStorage
  behind a KeyValue interface (memory fake in tests).
- Design: cards parody a posted "Notice of proposed development" sign; colors follow
  land-use map conventions (residential yellow, mixed-use orange, commercial red, civic blue,
  park green). Archivo (condensed, variable width) for names, Newsreader for bios.
  Swipe right stamps "Approved", left "Denied".
- No photos yet: src/components/Facade.tsx draws an illustration from each building's stats.
- 10 made-up sample buildings (placeholder: true). Real data must follow CONTENT-GUIDE.md.
- Tests run with reduced motion (see src/test/setup.ts) so swipes apply instantly.
- "Reset progress" in the portfolio is for the prototype; reconsider before launch.

## 2026-12-12: T011 data check script
- `npm run check-data` validates buildings.json with the same validator the tests use, prints a summary (rarity, land use, status, real buildings missing photos) and exits 1 on problems. Runs with Node's built-in TypeScript stripping, so no new dependency. Added to AGENTS.md checks.

## 2026-12-12: T012 IMPORTING.md
- Step-by-step guide for adding a real BuildSD building: which article facts map to which field, rarity, writing the profile, photos (public/photos/, credited), and checks. Includes a made-up example entry, clearly labeled, that passes the validator.

## 2026-12-12: T013 swipe feel
- Card motion moved to src/components/swipeFeel.ts as a pure function (tested): the card springs back with a slight overshoot when released short of the threshold, the next card grows from 96% to full size as the top one is dragged away, and reduced-motion users get no transitions.
- buzz(): short vibration on decisions (different pattern for approve/deny). Works in Android browsers; iOS Safari has no vibration API, so it silently does nothing there.
- Checked in a 390x844 browser: mid-drag next-card scale, spring back to 0,0, full swipe counts.

## 2026-12-12: T014 photo carousel
- src/components/PhotoCarousel.tsx on the full profile: invisible left/right half buttons (labelled Previous/Next photo, disabled at the ends, no wrap-around), progress bars at the top, and a hidden 'Photo n of m' for screen readers. One photo shows no controls; no photos falls back to the drawn facade. The swipe card still shows only the first photo.

## 2026-12-12: T015 installable PWA, offline
- public/sw.js (hand-written, no new dependency): on install it caches the page, every file the page and its stylesheet refer to (JS, CSS, fonts) and the icons. Pages are network-first so new deploys show up; everything else is cache-first (built files have hashed names). Registered only in production builds (src/registerServiceWorker.ts); failures are ignored, e.g. in sandboxed previews.
- PNG icons (192, 512, maskable 512) generated from public/icon.svg; manifest has id, scope, start_url, standalone display.
- Checked in Chromium: page becomes controlled by the service worker, all files cached, and after going offline a reload still shows the deck with fonts.
- Lighthouse: version 12 removed its PWA/installability audit, so instead I used Chrome's own check (DevTools protocol Page.getInstallabilityErrors and Page.getAppManifest): no installability errors, no manifest errors.
- If you change sw.js, bump CACHE in it. Old hashed files stay in the cache after deploys (small); prune them later if it matters.

## 2026-12-12: T016 share card
- Share button on the match screen. src/share/shareCard.ts draws a 1080x1350 PNG on a canvas: app name, rarity, the building illustration with an Approved stamp, "It's a match", name (wraps to 2 lines), neighborhood, and as much of the bio as fits (ellipsis if cut). Layout is a pure list of draw operations (unit tested with a fake text measurer); drawing is tested with a mock canvas context.
- src/share/share.ts: uses the Web Share API with the image file where the device supports sharing files (phones: Discord, Messages...), treats closing the share sheet as cancelled, and otherwise downloads the PNG. Tested for each path.
- The illustration is copied from the facade SVG already on screen, so no new dependency. Checked in Chromium: the download is a correct 1080x1350 image.
- Once the app has a public URL, add it to shareText() so shared posts link back.

## 2026-12-12: T017 deploy setup
- DEPLOY.md: Cloudflare Pages from GitHub (build `npm run build`, output `dist`, NODE_VERSION 22), per-PR previews, custom domain, other static hosts.
- public/_headers: no-cache for sw.js and the page, long-term caching for hashed assets/.
- Checked: dist served from a subfolder (/games/curb-appeal/) loads with no 404s, the service worker registers with that subfolder as its scope, and it reloads offline.

## 2026-12-12: T018 API design
- API.md: anonymous swipe tallies on a Cloudflare Worker + D1. Random device id (stored only as an HMAC), batched idempotent POST /api/swipes, 10-per-device-per-day cap mirroring the game, smoothed leaderboard scores, team-only stats behind Cloudflare Access, no IPs or cookies stored. Open questions for a human: public "most denied" board (recommend no), retention, leaderboard period.
- Added T019-T022 to TASKS.md.

## 2026-12-12: Decision on denials
- The owner decided: no public "most denied" board. Denials stay in the team-only view. Recorded in API.md (Decisions); retention and leaderboard period are still open.

## 2026-12-12: T023 BuildSD sign-in
- New dependency: firebase (Auth only), because BuildSD's accounts are Firebase Auth. It's split into its own chunk and loaded only when a player opens sign-in, or at launch if the device was signed in last time (flag `curb-appeal:signed-in` in storage). Players who never sign in don't download it.
- Email and password sign-in, sign-out and password reset. No sign-up: new players are linked to buildsd.org, since buildsd.org may set up profile data when an account is created there.
- Settings come from VITE_FIREBASE_* env vars (.env.example). Without them sign-in is hidden, so the phone preview and local builds are unchanged. Setup steps for the BuildSD team are in ACCOUNTS.md.
- The UI talks to an AuthService interface (src/auth/auth.ts); tests use a fake, so they never touch Firebase. Wrong-password and unknown-email errors share one message, matching Firebase's email enumeration protection.
- Nothing is stored in the account yet. API.md now describes sync through the Worker using verified Firebase ID tokens, keyed by HMAC(uid). Added T024 (merge rules) and T025 (token verification).

## 2026-12-12: T022 Daily streak
- Streak rules are pure functions in src/game/game.ts: extendStreak (same day keeps it, the next day adds one, a gap starts over at 1), currentStreak (alive until the end of the day after the last swipe, then 0) and previousDay (calendar math, so month/year ends and DST are fine). Tested across midnight, a skipped day, month and year ends, and old saves without a streak.
- The streak is saved as an optional streak field on the game state, so existing saves keep working (version stays 1).
- Top bar shows it under the swipes count: an orange flame once today's swipe is in, an outlined flame (and 'swipe today to keep it' for screen readers) until then. Hidden at 0.
- Top bar items no longer wrap; checked at 320, 360 and 390px wide.

## 2026-12-12: T024 Progress merge rules for syncing between devices
- mergeProgress in src/game/merge.ts combines two devices' saved progress: matches are a union keeping the earliest match time; today's swipes are a union capped at the daily limit; swipes from earlier days are dropped; all-time totals take the larger of each (adding would double count on every re-sync); the streak comes from the device that swiped most recently.
- The result doesn't depend on which state comes first, and merging again with either input changes nothing, so retries and out-of-order syncs are safe. Tests cover both, plus a building matched on two devices and two devices that together swiped past the limit.
- API.md updated with the totals and streak rules. Not wired into the app yet: that needs the /api/progress endpoint.

## 2026-12-12: T021 Portfolio stats and filters
- Pure functions in src/game/portfolio.ts: matchedBuildings, portfolioStats (each rarity as 'have of total', land uses most first), neighborhoodCounts and inNeighborhood. Tested.
- Portfolio page: a stats box (rarity collected out of how many exist, plus land use totals with their colors) and a scrolling row of neighborhood chips with counts. Picking a neighborhood filters the tiles and the stats (rarity totals then count only that neighborhood's buildings). The chips only appear when matches span 2+ neighborhoods; a filter for a neighborhood no longer in the portfolio falls back to All.
- Added LAND_USE_LABEL to src/data/schema.ts.
- Checked at 390x844, filtered and unfiltered.

## 2026-12-12: T019 First-visit intro
- src/components/Intro.tsx: three screens (how to swipe, matches with each rarity's real match chance from MATCH_CHANCE, the daily limit and streak), with Next, Skip and Start swiping. Escape or tapping outside also closes it.
- Shown once: shouldShowIntro/markIntroSeen in src/game/storage.ts use the key curb-appeal:intro-seen. Players who already have saved progress never see it. Arrow-key swiping is paused while it's open.
- Existing app tests now start from a device that has seen the intro; new tests cover the walkthrough, skipping, Escape, not showing again and existing players.
- Checked at 320 and 390px wide.

## 2026-12-12: T020 Automated accessibility checks
- New dev dependency: axe-core (the standard accessibility rule engine). Used directly through a small helper, src/test/axe.ts, instead of a wrapper package, so it doesn't depend on a particular Vitest version.
- src/a11y.test.tsx runs axe on the deck, every intro step, the full profile, the match screen, the portfolio (with stats, filter and sign-in row), the empty portfolio, the sign-in sheet with an error showing, and the out-of-swipes screen: no violations. A first test feeds axe a deliberately broken page to prove the checker catches problems.
- jsdom can't measure colour contrast, so I also ran axe in real Chromium against the production build (390x844, same screens). It found two problems, now fixed: the Approve button's white text on green was 4.4:1 (needs 4.5:1), so --approve is now #2a7344 (5.0:1, share image updated to match); and the out-of-swipes and all-caught-up screens had no main heading, so their titles are now h1. After the fixes: no violations on any screen.

## 2026-12-12: T025 Firebase ID token verification for the API Worker
- worker/verifyIdToken.ts: verifyIdToken checks the RS256 signature against the supplied key set first, then audience (project id), issuer, expiry, issued-at and sign-in time (30 seconds of clock difference allowed) and a 1-128 character user id. It returns the uid, email and email-verified flag, or a reason code; bad input never throws. googleKeys() fetches Google's securetoken keys and caches them for the response's max-age.
- No new dependency: Web Crypto does the RSA check and is built into Cloudflare Workers, browsers and Node, so jose isn't needed.
- Tests sign tokens with key pairs generated in the test (no network): valid token, wrong key with a known kid, edited claims, unknown kid, HS256 and alg none, another project, each time check including the 30-second edge, user id length, and malformed input. The key cache is tested with a fake fetch and clock.
- worker/ is now type-checked (tsconfig include). The test setup file skips browser-only steps when a test runs in plain Node.
- The rest of the Worker still waits for API.md to be approved.

## 2026-12-12: Decision on leaderboard periods
- The owner decided: weekly and monthly leaderboards (plus all-time). API.md updated: period=week|month|all, which=current|previous for last period's final results, weeks Monday to Sunday and months by calendar, both in San Diego time, all computed from daily_totals. Retention is still open (recommendation in API.md: 30 days of raw swipes).

## 2026-12-12: Decisions on retention and player profiles
- Retention: raw swipes are kept 30 days, then deleted once they're in daily_totals; daily totals are kept. Recorded in API.md, which now has no open questions (still no Worker code).
- Player profiles: the owner wants the "your own dating profile" idea as a profile for the player that buildings react to. Added to GOAL.md and ROADMAP.md (new M4), with tasks T030-T034. Version 1 stays on the device with answers picked from lists, so there's nothing to moderate.

## 2026-12-12: T030 Player profile: data format and rules
- src/game/profile.ts: PlayerProfile (optional name up to 24 characters, avatar id, exactly 3 answers from 3 different prompts, and looking-for lists: building types, height, stage, extras), profileProblems validator, heightOf (low 1-4, mid 5-11, high 12+ stories), hasExtra (150+ homes; any affordable homes; parking at most half the homes, or none; unknown stats count as no), and save/load/clear on the device under curb-appeal:profile. A damaged save loads as no profile.
- src/data/profilePrompts.ts: 6 prompts with 6 answers each, in the content guide's voice. Every answer has a topic for the match-screen reactions (T033).
- src/data/avatars.ts: 10 avatar ids and labels (drawings come with the editor, T031).
- No free text except the name, so there's nothing to moderate. 'Near transit' is left out until the building data has a transit field.
- The profile is stored separately from game progress, so Reset progress keeps it.

## 2026-12-12: T031 Profile editor page
- src/components/ProfilePage.tsx: a 'You' page with an edit mode (name, avatar, three prompt slots, looking-for chips) and a view mode (the profile as a card with its prompts and looking-for tags, Edit, and Delete with a second tap). Prompt slots never offer a prompt already used in another slot; switching a slot's prompt clears its answer. Saving without three answers shows an error and moves focus to the first unanswered prompt. All choices are native radio buttons and checkboxes styled as chips, so keyboards and screen readers work.
- src/components/Avatar.tsx: 10 drawn SVG avatars (hard hat, palm tree, trolley, taco, tower crane, surfboard, bicycle, dog, sun, coffee). No photo uploads.
- Top bar: a round You button (your avatar, or an outline person icon before you have a profile). To fit it, phones narrower than 410px show the Portfolio button as a cards icon plus the count; screen readers still hear 'Portfolio N'. Checked at 320, 360, 390 and 420px.
- The portfolio invites players without a profile to make one.
- Tests cover making, saving, reloading, validation, prompt rules, optional name, editing with cancel, deleting and the invite; axe runs on the editor and the saved profile.
- A real-browser contrast check found the red error text and the red 'Tap again' confirmations were 3.8:1 on the page background; added --deny-text (#a83223, 4.8:1) for small red text.

## 2026-12-12: T032 Buildings that are your type are more likely to approve you back
- src/game/fit.ts: fitScore (0 to 1, the share of the player's preference groups a building meets; empty groups don't count; extras count by the share the building has; no preferences is 0), matchChance (rarity chance x (1 + 0.25 x fit), so a perfect fit takes common from 60% to 75% and landmark from 10% to 12.5%; never lower than without a profile) and isTheirType (fit of 75% or more).
- swipe() takes an optional chance, defaulting to the rarity chance; the app passes matchChance for the player's profile. Game rules stay independent of profiles.
- The full profile sheet says "You're their type, so they're a little more likely to approve you back" when it fits. The intro's odds screen mentions the profile bonus.
- Tests cover each preference, partial extras, averaging, the 25% cap, never-lower, no profile, the threshold, and an app test that the note shows only for a fitting building.

## 2026-12-12: T033 Buildings react to your profile when you match
- src/data/reactions.ts: lines for particular answers, three templates that use an answer's topic, and trait lines for building type, height, stage and extras.
- src/game/reaction.ts: reactionCandidates and reactionLine. Trait lines are only candidates when the building's data really has that trait, so no made-up facts. The pick uses a hash of the building and the profile's answers and preferences, so the same building and profile always give the same line (name and avatar don't change it). No profile, no line.
- The match screen shows the line in quotes under the match text.
- CONTENT-GUIDE.md: new section on profile prompts and reaction lines (feelings, not facts; under about 90 characters).
- Tests: stable picks, variety across buildings, trait lines only when true, every line starts with the building and fits a phone, line keys match real answers, and app tests for the match screen with and without a profile.

## 2026-12-12: T034 Share your profile as an image
- src/share/profileCard.ts: profileCardLayout (avatar beside the name, the three prompts in boxes, then what you're looking for) and makeProfileImage. Answers wrap to at most two lines with an ellipsis; tags are packed between whole tags into at most three lines, ending with '+N more' if needed (packTags, tested).
- Shared code: share.ts now has a generic shareImage (share sheet, else download) used by shareMatch and the new shareProfile (file curb-appeal-profile.png). shareCard.ts has a generic renderShareImage; the match image works as before.
- The profile page has a Share button next to Edit, with the same status messages as the match screen.
- Tests: layout content, avatar position, empty name and no preferences, a worst case (longest answers, long name, every preference) staying inside the card, tag packing, profile share file name and text, and the Share button. Checked the real 1080x1350 PNG from Chromium, including the worst case.

## 2026-12-12: T035 Daily limit on approvals instead of swipes
- Rules (src/game/game.ts): DAILY_APPROVALS = 10 and DAILY_SEEN = 40 replace DAILY_SWIPES. Denying is free. The day ends, for approving and denying alike, when the approvals are used up or 40 buildings were shown. Unused approvals don't carry over. New: approvalsLeft, seenLeft, dayEnd.
- Deck order: buildings the player has never been shown come first, then the ones seen longest ago (new lastSeen field), so a denied building doesn't return until the rest have had a turn. The daily shuffle still decides the order within each group.
- Old saves: progress saved before this change has no approvedToday, so that day's swipes all count as approvals. Nothing is lost.
- Sync merge (src/game/merge.ts): approvals are the union capped at 10; buildings seen are capped at 40 and approved ones are never dropped; lastSeen keeps the latest day per building.
- UI: the top bar says '10 approvals left'; the deck shows 'Building 5 of 40 today. Denying is free.'; two end-of-day screens (out of approvals; seen today's 40 buildings, with a nudge if approvals were left over); intro step 3 explains the rule.
- Top bar on narrow phones: the longer wording overflowed at 360px. Below 390px it reads '10 approvals', below 370px the streak reads '365-day', and the Portfolio button uses its icon below 425px (was 410px). The hidden words stay for screen readers. Swept every width from 320 to 430px with a 365-day streak and 48 matches: no overflow.
- Docs: README, GOAL, ROADMAP and API.md use the new limits (the server cap becomes 40 events a day, at most 10 approvals). API.md's Ranking section notes that a denial now often means 'not a top pick today', not dislike. T026 and T027 are reworded to match.
- Tests: limits, both ways the day ends, deck order, old saves, merge caps, the counter, both end-of-day screens, and axe on the new screens. Real-browser axe with contrast checks is clean on 10 screens at 390px and 340px.

## 2026-12-12: T036 Ship the building list as its own file
- buildings.json is no longer baked into the main script. src/data/buildings.ts imports it with ?url, so the build gives it its own hashed file (assets/buildings-<hash>.json), and loadBuildings() fetches it at start.
- vite.config.ts has a small plugin (preload-buildings) that adds a preload link for that file to index.html. It downloads alongside the script, and the service worker, which caches whatever index.html refers to, keeps it for offline. The build fails if the file wasn't given its own file.
- src/components/BuildingsLoader.tsx fetches the list, shows 'Loading buildings' only if that takes more than half a second, and shows 'Couldn't load the buildings' with a Try again button if it fails. main.tsx wraps App in it. App's buildings prop is now required.
- Why: at about 900 bytes a building, 200 buildings would add about 175 KB to a main script that was at 89 KB gzipped of T028's 100 KB budget. The main script is now 87 KB gzipped and no longer grows with the building list.
- Tests: the loader's loading, failed and retry states; loadBuildings on good, failed and malformed responses.

## 2026-12-12: T037 Permanent building ids
- src/data/building-ids.json lists every id that has ever shipped as active or retired. The rules are pure functions in src/data/ids.ts (checkIds, registerNewIds).
- npm run check-data now fails when a building's id isn't registered, when an active id is missing from buildings.json (renamed or deleted), and when a retired id is reused. 'npm run check-data -- --register' adds new ids. A unit test also checks that the two files agree, so npm test catches it too.
- Why: players' matches are saved by id. Renaming one silently drops that building from every portfolio, and reusing one hands players a building they never matched.
- The top bar's portfolio count now counts only buildings still in the game, the same as the portfolio page.
- IMPORTING.md: ids are permanent, how to register a new building, and how to retire one. The sample buildings get retired this way once real ones are in.
- Tests: every rule, registering, and an app test with a saved match for a removed building. Also ran check-data by hand against a rename, a registration, a retirement and a reuse.

## 2026-12-12: T038 Real-browser checks in the repo
- New dev dependency: @playwright/test, pinned to 1.63.0. Why: the checks that found the last few layout and contrast bugs were one-off scripts outside the repo, and they need a real browser, which the unit tests' jsdom is not.
- 'npm run e2e' builds the app, serves the production build and runs e2e/:
  - layout: no screen scrolls sideways at 320, 360, 390 and 430px, and the top bar fits at every width from 320 to 430px on the swipe, portfolio and profile pages with a 365-day streak and a two-digit portfolio count.
  - a11y: axe with colour contrast on all 16 screens listed in e2e/screens.ts.
  - play: a first visit through a match and a reload; denying is free; retrying after the building list fails to download.
  - offline: everything the page uses is in the offline cache, and the game loads with the network off.
- Bugs these checks found, fixed here:
  - Offline right after a first visit failed on hosts that send 'Vary: Origin' (vite preview does). The page's requests carry an Origin header and the precache's don't, so the service worker's cache lookups missed. Lookups now ignore Vary; built files have hashed names, so the address is enough.
  - The portfolio page scrolled sideways at 320px, because its 'Swipe' button is wider than the portfolio icon.
  - With a long streak the top bar's contents were up to 17px wider than the bar in several width bands. They spilled into the page margin, which the earlier sweep (page width only) didn't catch.
- Top bar: 'left' and 'streak' now drop out on their own when space is tight (they wrap onto a second row that isn't shown) instead of at fixed breakpoints, and the name scales smoothly below 390px. Screen readers still get the full text.
- Vitest now only picks up tests under src/ and worker/, so it leaves e2e/ alone.
- AGENTS.md: run npm run e2e before committing; every new screen gets an entry in e2e/screens.ts.

## 2026-12-12: T039 Run every check on each pull request
- .github/workflows/checks.yml runs on every pull request and on pushes to main: npm ci, the data check, the unit tests, the build, then the browser checks. The Playwright browser is cached by version. If the browser checks fail, their screenshots are kept for 7 days as a download on the run's page.
- The workflow only reads the repository (permissions: contents: read) and uses no secrets.
- Not verified yet: a workflow can only run once it is on GitHub, so its first real run is on this branch's pull request.
- For the repo owner: in the repository's Settings, protect main and require the 'checks' check, so a pull request with a red check can't be merged.
- AGENTS.md says GitHub runs the checks and a red pull request doesn't get merged.

## 2026-12-12: T041 API foundation and POST /api/swipes
- New dev dependencies: wrangler 4.173.1 (Cloudflare's CLI, for running the site and API together locally) and miniflare 5.20261208.1 (the local Cloudflare runtime it is built on). Why: the tests run the API against a real local D1 database, the same SQLite engine Cloudflare runs, so the SQL is tested as it will run in production. No Cloudflare account or network is involved.
- worker/api.ts: createApi() returns a plain (request, env, ctx) handler built on web standards plus D1, so it runs as a Pages Function, as a Worker and under Node in tests. functions/api/[[path]].ts is the three-line Pages adapter. public/_routes.json sends only /api/* to the Function, so the site's own files never use up the Function request allowance.
- POST /api/swipes (worker/swipes.ts): refuses a malformed or oversized body (16 KB, 50 events); drops single events with an unknown building, a bad direction or a day more than one day from San Diego's date; stores the rest.
- The daily limits (40 swipes, 10 approvals, taken from src/game/game.ts) are part of the INSERT itself and each request is one transaction, so simultaneous requests can't get past them. A repeated swipe (same player, building, day) is ignored, so retries are safe.
- Players are stored only as HMAC-SHA256('device:<id>', HASH_SECRET). With no database, or a secret shorter than 16 characters, the API answers 503 and stores nothing.
- Schema (worker/db.ts): swipes, daily_totals, meta, cache. A trigger keeps daily_totals in step with swipes inside the same transaction, so leaderboards are always current and there is no nightly roll-up to run. The Worker creates missing tables on its first request, so setup needs no migration step.
- Raw swipes older than 30 days are deleted after the first swipes request of each day (claimed in the meta table so it runs once across all Workers). Pages Functions can't run on a timer, which is why it isn't a nightly job; if nobody plays on a day, nothing is added or deleted that day.
- Changed from API.md's sketch: the column is player_hash (it will hold account hashes too), the primary key is (player_hash, day, building_id) so the limit check is an index lookup, and totals are kept by trigger instead of a nightly job. API.md gets updated with the rest of the server.
- The service worker now leaves /api/ alone. It was caching every same-site GET forever, which would have frozen the leaderboard.
- Tests (worker/*.test.ts): 27 new, most against the real local D1: counting, repeats, dropped events, both limits (across requests, across days, and with three requests at once), hashing, bad bodies, size limit, missing settings, self-created tables, and the cleanup.

## 2026-12-12: T042 GET /api/leaderboard
- worker/leaderboard.ts: GET /api/leaderboard?period=week|month|all&which=current|previous. Weeks run Monday to Sunday and months are calendar months, by San Diego's date. Defaults to this week; all time has no 'previous'.
- Ranking is the smoothed approval rate from API.md: (approvals + 5 x site average) / (swipes + 5). Anything with fewer than 20 swipes in the period is left off. Buildings no longer in the game are ignored.
- To keep the 'no public most-denied board' decision true of the data as well as the page, the response holds only the top 10 buildings, the top 5 neighborhoods and the building types, each with its approvals and score. It has no denial or swipe counts, and the bottom of a list is never sent. This is narrower than API.md's sketch, which listed every building with its swipe count.
- Computed boards are stored in the cache table: 10 minutes for a period in progress and for all time, 1 hour for a finished period. However many people look, the totals are recounted at most once per interval, and every other request costs one row read. Browsers may reuse a response for half that long.
- The router is now a table of routes, and unknown paths such as /api/constructor are a plain 404.
- Tested the whole thing in Cloudflare's local Pages runtime (wrangler pages dev dist --d1 DB=...): the Function compiles as is, the tables create themselves, a repeated swipe isn't counted twice, and the site's own files are served without touching the Function.
- Tests: 22 new. Date ranges, query parsing, scoring, ranking and ties, roll-up into neighborhoods and types, each period against the real local D1, top-of-list only, the 20-swipe floor, caching and expiry, and swipes posted by 25 devices showing up on the board.

## 2026-12-12: T043 The app sends swipes to the API
- src/api/outbox.ts: a random device id made on first use (kept in localStorage under curb-appeal:device, tied to nothing else) and the queue of swipes waiting to be sent (curb-appeal:outbox). The queue holds one swipe per building per day and drops anything older than yesterday, which the API would refuse anyway, so it stays small even where it can never be sent.
- src/api/sender.ts: createSender() posts the queue to /api/swipes, up to 50 at a time, once 5 swipes are waiting, at launch, and whenever the app is hidden or closed (the request is sent with keepalive so it survives the page going away).
- Failures never touch the game. Offline or a server error: the swipes stay queued, and swiping alone doesn't retry for a minute. A batch the API refuses outright (400, 413) is dropped so it can't block the queue. Where there is no API at all (404, 405, or a static host answering with a web page) it stops asking for the rest of the visit.
- App takes an optional sender and hands it each decision the game allowed, with whether it matched. main.tsx creates the storage once and shares it between the game and the sender.
- VITE_API=off builds an app that sends nothing (for hosts that only serve files); it is on by default. .env.example explains it.
- Local development: 'npm run build && npm run api' serves the built site and the API together at localhost:8788 with a local database (.wrangler/, ignored by git). With that running, 'npm run dev' forwards /api to it.
- Tests: 27 new. Device id, queue rules, and the sender with a fake fetch: batching, offline, server errors, back-off, no API, refused batches, long queues, stale swipes, one request at a time, and a swipe made while a request is in flight. Two App tests cover what gets reported.

## 2026-12-12: T044 Leaderboards page
- src/components/Leaderboards.tsx: Week / Month / All time, each with the top buildings (tap one to open its profile), neighborhoods and building types, plus a link to last week's or last month's final results. Rows carry the land-use color on their edge, like the key on a zoning map.
- States: 'Counting approvals' while loading (shown only if it is slow), 'Couldn't load the leaderboards' with Try again, and 'Not enough swipes yet' when nothing has 20 swipes. Boards fetched once aren't fetched again in the same visit; a failed one is tried again when you come back to it.
- The page shows approvals only. There is no denial count anywhere on it, and a test checks for that.
- Getting there: a Leaderboards button on the portfolio page and on both end-of-day screens. The top bar was left alone; it has no room for another button at 320px. If leaderboards should be more prominent, the next step is a bottom tab bar (Swipe / Portfolio / Leaderboards / You).
- src/api/leaderboard.ts: the loader checks the reply's shape before the page trusts it (a static host can answer any address with a web page) and keeps only the fields the page uses. rangeLabel() writes 'This week, Dec 7 – 13', 'November 2026', 'All time'.
- App takes an optional leaderboards loader. A build with VITE_API=off has no Leaderboards button at all.
- A building in the reply that this copy of the app doesn't know (added since it was cached) is skipped, and the others keep their ranks.
- vite preview no longer forwards /api anywhere, so the browser checks run against the built site alone, as on a plain static host.
- Tests: 21 new unit tests (loader, labels, page states, tabs, retry, entry points, axe). Browser checks: four leaderboard screens added to the layout and accessibility lists, and two new play checks that swipes are sent after five, when the app is hidden, and at the next launch after being offline. 47 browser checks in all.

## 2026-12-12: T045 Team stats for the BuildSD team
- worker/team.ts and GET /api/team-stats?period=week|month|all&which=current|previous: every building swiped in the period with its approvals, denials and matches, plus day-by-day totals (the last 90 days at most for all time). Buildings since retired are included; the numbers are history.
- Who gets in: a signed-in BuildSD account whose user id is in TEAM_UIDS, or whose email is in TEAM_EMAILS and verified by Firebase. This replaces API.md's Cloudflare Access idea: it needs no extra Cloudflare product and uses the sign-in the app already has. Everyone else, signed in or not, gets the same 404 as an address that doesn't exist. Until FIREBASE_PROJECT_ID and a team list are both set, nobody gets in. Replies are never cached.
- worker/verifyIdToken.ts: tokenReader() reads 'Authorization: Bearer <token>' and, when a token names a signing key it hasn't seen, fetches Google's keys again (at most once a minute) before refusing it.
- App: AuthService.getToken() hands out the Firebase ID token (Firebase is loaded for it only on a signed-in device). src/api/team.ts loads and checks the reply; src/components/TeamStats.tsx shows totals, a sortable table (most swiped, most approved, most denied, best rate) and the by-day table, newest first.
- The way in is a 'Team stats' row on the portfolio page. It appears only after the API has said yes for the signed-in account, which is asked once per account and only when the portfolio is opened.
- The page reminds the team that denying is free, so a denial often means 'not a top pick today'.
- main.tsx now creates the sign-in service and passes it to App (App no longer builds a default one).
- Browser checks now build with made-up Firebase settings and answer Firebase's requests themselves (mockSignIn in e2e/helpers.ts), so signed-in screens are covered for the first time: the sign-in sheet with an error, the account sheet, the signed-in portfolio, and three team stats screens. That found the team table 27px too wide at 320px; fixed.
- Tests: 34 new unit tests (team list rules, token reading and key refresh, the endpoint against the real local D1 including seven ways of being refused, the loader, sorting and totals, the page, and its entry point). 59 browser checks in all.

## 2026-12-12: T046 Signed-in players: account swipes and saved progress
- A signed-in player's portfolio is now saved to their BuildSD account and follows them to any device. Signed-out players are unchanged: everything stays on the device.
- worker/progress.ts and /api/progress (GET, PUT, DELETE), all needing a valid sign-in token (401 otherwise). PUT merges the device's game into the account's with the same rules the app uses (src/game/merge.ts) and returns the result. The server rebuilds the save from the fields the game uses, so nothing else can be stored, and drops ids of buildings that have never shipped (src/data/building-ids.json), which also bounds how big a save can get.
- The row is keyed by the hash of the account id and holds the game state only: building ids, dates, counts. A new table, progress, creates itself like the others.
- Resets: DELETE empties the account's save and adds one to its 'epoch'. Each device remembers the epoch it last saw; a device that is behind has its copy replaced instead of merged. Without this, resetting on a phone would be undone by the laptop at its next sync. A two-device test (worker/sync.test.ts) runs the app's own sync code against the real API and local database to prove it.
- Two devices can disagree about today's date by a day; the later date wins, so a save from a phone that is behind can't bring back yesterday's swipes as today's.
- POST /api/swipes: with a valid token the swipes count under the account hash, so the daily limits and one-swipe-per-building rule hold across a player's devices. Without one, or with a bad one, they count by device as before.
- App: src/api/sync.ts (the protocol) and src/api/useProgressSync.ts (when to sync: at sign-in or launch, 15 seconds after the last swipe, at once when the app is hidden, when coming back after 5 minutes, and a minute after a failure). A reply that arrives after a reset or a sign-out is thrown away.
- One device, two accounts: progress made signed out joins the first account to sign in. After that the device follows whichever account is signed in; a different account's game replaces what is shown instead of mixing the two.
- Reset progress on a signed-in device now says 'on every device' and tells the account; if that fails (offline) it is remembered and done before the next save.
- The account sheet says whether the portfolio is saved, saving, or couldn't be saved. Where the build or server has no account API it says the portfolio stays on the device.
- App now has one path for changing game state (commit), used by swipes, sync replies and reset.
- Not synced: the player's dating profile, which stays on the device.
- Tests: 57 new unit tests (save checking, the three routes, resets and epochs, account-keyed swipes, the sync protocol with a fake API, two devices against the real API, and when the app syncs). One new browser check signs in on a 'phone' and a 'laptop' and follows a portfolio and a reset between them. 60 browser checks in all.

## 2026-12-12: T047 Public boards are never the whole ranking
- Found while running the app against the local Cloudflare runtime with 10 sample buildings: the public top 10 was then the entire ranking, so its last row (0 approvals) was in effect the 'most denied' building, which the owner decided not to publish.
- worker/leaderboard.ts: a building or neighborhood is now listed only if it has at least one approval and is approved at least as often as the site-wide average, on top of the 20-swipe floor and the top-10 / top-5 cut. However few buildings there are, the bottom half of the ranking is never sent.
- Building types are still all listed: they are five broad categories, not anyone's project.
- The leaderboards page's footnote says so.
- Tests: 2 new, 5 updated for the new rule.

## 2026-12-12: T048 Docs for the API as built
- API.md rewritten from the proposal into a description of what exists: routes with real replies, who a player is, what is stored (and what never is), limits, settings, a code map, how it was checked and what hasn't been. Three decisions made while building are recorded next to the owner's three: public boards never show the bottom of a ranking, team stats use BuildSD sign-in and a team list instead of Cloudflare Access, and Reset progress deletes the account's save.
- DEPLOY.md: the planned address is curb-appeal.buildsd.org (a hyphen: an underscore can't get an HTTPS certificate), to be set before any link is shared. New sections for the address, the API (create the D1 database, bind it as DB for Production only, add HASH_SECRET once and never change it, redeploy, check), saved progress and team stats (FIREBASE_PROJECT_ID, TEAM_EMAILS), what the free plan covers, running it locally, and building with VITE_API=off for file-only hosts.
- ACCOUNTS.md: what signing in does now (saved portfolio, account-wide limits, reset on every device, team stats) and one new setup step.
- README, ROADMAP, GOAL, AGENTS.md and .env.example brought up to date. AGENTS.md now tells agents where the API lives and that public replies must never carry denial counts.
- Full local run, recorded in API.md: the built app in a real browser against wrangler pages dev with a local D1, 19 of 19 checks, including a search of the database files for the test account's id, its email and the device ids (none found). The Function used for that run trusted a local test key instead of Google's; nothing has run on a real Cloudflare account or with a real BuildSD account yet.
- Queued for agents: T049 a link that opens a building, T050 share the week's top building as an image, T051 save the dating profile to the account. T040 is still open.

## 2026-12-12: T052 BuildSD's colours and typefaces
- The user offered BuildSD's look, so the game now wears it: cream paper (#F2E4CB), black keylines, BuildSD green for Approve and primary buttons, and BuildSD's gold, orange, red and teal as the land-use colours. Read from buildsd.org's own stylesheet variables.
- Type: Orelega One for the wordmark, titles and building names, Barlow for text, Barlow Condensed for the rubber stamps and big numerals, and La Belle Aurore (BuildSD's script face) for the note a building leaves when you match. All four are open-licensed (OFL) and self-hosted; src/fonts.css loads only the Latin subset as woff2 (132 KB in all, was 317 KB), and the build preloads the four the first screen needs.
- src/theme.ts holds the palette and font stacks for the drawings, avatars and share images; src/styles.css has the same values as CSS variables; theme.test.ts fails if they drift apart.
- Two greens: #009900 is BuildSD's own, used for fills and the stamp; #007000 is deeper, for small text and buttons, because white or cream text on #009900 is under the 4.5:1 contrast the checks require.
- Share images, the app icon (now with a heart for a door), the manifest and the browser bar colour match. On screens wider than a phone the game is a column of paper on a tan desk.
- New: npm run shots saves a picture of every screen in e2e/screens.ts into shots/ (SHOTS=1280 for another width); npm run icons re-exports the PNG icons from icon.svg.
- New browser check: sharing a match downloads a real 1080x1350 PNG.
- This is one commit so it can be reverted on its own if the old navy-on-concrete look is preferred.

## 2026-12-12: T040 Offline cache follows each build; font and script budgets (T028)
- T040: the build now writes its list of files into sw.js (serviceWorkerFiles in vite.config.ts). The service worker caches exactly that list on install and, on activation, deletes cached files under assets/ that aren't in it. Because sw.js now differs on every deploy, phones notice a new version through the normal service-worker update, instead of old files piling up. The Firebase chunk is listed but only cached once a player signs in.
- Browser check: files planted in the cache as if left by an older version are gone after activation, a file outside assets/ is kept, and this version's script and building list are there. The offline check still passes.
- A page still open from before a deploy keeps what it already loaded; if it later asks for an old on-demand file, that comes from the network.
- T028: fonts. Before the retheme a first visit fetched Archivo (90 kB) and Newsreader (58 kB), 148 kB. Now it fetches Orelega One (24 kB), Barlow 400/600/700 (68 kB) and Barlow Condensed 700 (22 kB), 114 kB, with the first four preloaded from index.html; the handwriting face (18 kB) only loads on a match with a note. All use font-display: swap. Browser check: e2e/loading.spec.ts lists the fonts a first visit requests.
- T028: npm run build now ends with scripts/check-size.mjs, which fails if the main script is over 100 kB gzipped. It is 93.8 kB today, so there is little room: the next big feature should load on demand.

## 2026-12-12: T053 Sounds for swipes, taps and matches
- src/sound/sounds.ts describes each sound as a few notes and noise bursts; src/sound/player.ts plays them with the Web Audio API. No audio files, so nothing to download or license, and about 1 kB of script.
- The signature sound is the rubber stamp: a soft thump, then two notes up (approve) or down (deny). A match adds a C major arpeggio; approve's two notes are in the same chord, so the two sound right together. Buttons tick, photo flips click, saving and sharing chime, sign-in errors and the end of the day have their own. Nine sounds in all, the longest under a second.
- One click listener on the app plays the tick for anything pressable; a control names another sound with data-sound, or data-sound="none" if it plays its own (Approve, Deny, Save profile).
- On by default at a low volume. A "Sound effects" switch on the profile page turns it off; the choice is saved on the device (curb-appeal:sound). While it is off, and before the first tap, the audio system is never started. On iPhones the silent switch also mutes it.
- Tests: the sound data (short, quiet, in range, approve rises, deny falls), the player against a fake audio system, and the app (which sound each action plays, one tick per label tap, the switch).
- Browser checks (e2e/sound.spec.ts) render the real audio into a buffer and measure it: a denial peaks at about 0.25 of full scale and is over in a third of a second; stamp plus fanfare peaks at about 0.45 with no clipping and is silent after 1.2 s.
- Not checked: how it sounds on a real phone speaker. The numbers say audible and not harsh; the volume is one constant (MASTER_GAIN) if it needs changing.

## 2026-12-12: T054 A tab bar for getting around, and a You page for settings
- src/components/TabBar.tsx: a bar at the bottom of every page with Swipe, Portfolio (a gold badge counts the matches), Leaderboards (only where the API exists) and You. The tab being shown has aria-current. The team stats page keeps the You tab lit.
- The top bar is now just the name and the day's status, so it no longer needs to shrink or hide words on narrow phones.
- src/components/YouPage.tsx: the dating profile, BuildSD sign-in, team stats for team accounts, the sound switch, 'How to play' (shows the intro again) and 'Reset progress'. A player without a profile gets an invitation instead of an open form; the editor has the page to itself.
- The portfolio page keeps the collection, one invitation to make a profile (it opens the editor directly), and a line saying where the portfolio is saved, with a sign-in link when signed out.
- End-of-day screens: the button is now 'See the leaderboards', so it isn't confused with the tab.
- The card stack's minimum height went from 480px to 300px and the notice drops a line or two on short screens, so the whole deck fits a 390x664, 360x640 and 375x553 screen without scrolling. Checked in e2e/layout.spec.ts, with the tab bar staying at the bottom of a long page and every tab's contents fitting from 320 to 430px.
- The swiping page had no main heading. The browser accessibility check had been passing it by mistake: axe skips that rule when one element covers most of the screen, which the top card used to. It now has a heading for screen readers ('Buildings to swipe').
- e2e/screens.ts: the You page before a profile, with a profile, signed in, and signed in to a team account. `npm run shots` takes SHOTS_HEIGHT for short screens.

## 2026-12-12: T055 Motion that answers the player
- A match is one orchestrated moment: the APPROVED stamp lands, the title pops, the building's note arrives, and paper confetti in the land-use colours falls (12 pieces for a common building up to 30 for a landmark). The confetti is CSS only and hidden from screen readers.
- Pages settle in when a tab opens, and a sheet dims the page behind it instead of cutting to dark.
- The approvals counter, the streak's flame and the portfolio badge animate when they change, never on page load.
- The intro's pictures arrive: DENIED then APPROVED land, the odds pop in, the big number pops.
- A player who has never swiped sees the top card lean right with APPROVED and left with DENIED, once, after the intro closes. It stops for good the moment they touch the card or decide, so it can't get in the way of a swipe.
- Stamps now animate the `scale` property, so each keeps its own tilt while landing.
- None of it runs under reduced motion. e2e/play.spec.ts checks that in a real browser (no running animations on the intro, deck or match screen), and with motion on checks that a drag during the hint moves the card at once and that the match plays its confetti.

## 2026-12-12: T056 Load the share-image code and the team page on demand
- The code that draws share images (shareCard.ts, profileCard.ts) is imported inside the Share buttons' handlers, and the team stats page is a lazy component, so none of it is in the main script any more.
- Main script: 96.4 kB gzipped before, 93.9 kB after (budget 100 kB). Measured with the build's source map: react-dom is about 206 kB of the script's 299 kB before compression, the app's own code about 80 kB.
- The new files are in the service worker's install list, so they work offline from the first visit. e2e/offline.spec.ts shares a match with the network off and gets its image.
- DEPLOY.md notes which code loads on demand.

## 2026-12-12: T057 End-of-day screens that sum up the day
- src/game/game.ts: daySummary() gives today's approvals, denials and the buildings matched today. It starts again at midnight, and a save from before approvals were recorded counts every swipe as an approval.
- The three end-of-day screens now show a 'Closed for today' stamp, today's figures, pictures of up to five of today's matches (each opens that building's profile; the rest are counted as '+N'), and the streak with what tomorrow makes it. The streak line only shows once today's swipe has kept the streak.
- 'See the leaderboards' is a quiet link under the main button, so the screen fits a 360x640 phone without scrolling. On a 320x568 phone it scrolls a little.
- e2e/screens.ts: a day that ends with seven matches and a 128-day streak.
- Found while running the checks: on a 320px screen the deck was 17px too wide until the web fonts loaded (the fallback fonts are wider), and a card flying off the side made the page briefly wider. The page now clips sideways overflow, the stamps scale with the screen, and the three action buttons tighten up under 340px. The layout check waits for fonts, looks for anything drawn past the screen's edges, and has a case with the fonts blocked.
- A check on sending swipes read the saved batch a moment too early; it now waits for the app to clear it.

## 2026-12-12: T058 A link preview for Discord
- vite.config.ts: a linkPreview build step adds Open Graph and Twitter-card tags to index.html (title, description, page address, picture with size and alt text). Addresses are full ones taken from VITE_SITE_URL, which defaults to https://curb-appeal.buildsd.org.
- scripts/make-og.mjs (npm run og) draws public/og.png, 1200x630: the wordmark, the pitch and two building cards stamped Approved and Denied, in the game's colours and typefaces. The picture is committed; it is not part of the offline cache.
- e2e/link-preview.spec.ts checks the tags on the built page and that the picture is served as a PNG at the promised size.
- DEPLOY.md and .env.example explain VITE_SITE_URL and how to redraw the picture.
- Not checked: how Discord itself renders the card, which needs the site to be live.

## 2026-12-12: T059 Arrow-key hints for players on a computer
- Deck.tsx: the Deny and Approve buttons carry a small keycap (left and right arrow), hidden from screen readers so the buttons keep their names.
- styles.css: the keycaps only show with a mouse in a window at least 560px wide; phones and touch tablets never see them.
- e2e/play.spec.ts: a check that the hints are hidden at phone size, shown at 1280px, and that the left arrow key denies.
- Looked at every screen at 1280x800: the game stays a phone-width column of paper on a tan desk, and nothing else needed changing.

## 2026-12-12: T049 A link that opens a building
- src/share/link.ts: pure rules for building links (?b=<id>): reading the id from an address, setting and removing it, and the clean link to post. Only well-formed ids count.
- App.tsx: a link opens that building's full profile over the deck; an unknown or retired id is ignored and taken off the address. The address follows whichever profile is open (from the deck, portfolio, leaderboards or end-of-day screens), so it can be copied, and is clean again when the profile closes. A first-time visitor who followed a link sees the building first; the intro waits until the profile closes.
- ProfileSheet.tsx: a 'Share this building' button. Phones get the share sheet; computers copy the link ('Link copied. Paste it in Discord!').
- share.ts: the text that goes with a shared match image now ends with the link to the building.
- Tests: link.test.ts, share.test.ts, App.test.tsx ('a link to a building'), and two browser checks (the link flow with a real clipboard, and the shared match text with a stand-in share sheet).
- Not checked: the share sheet on a real phone.

## 2026-12-12: T050 Share the week's top building as an image
- src/share/topCard.ts (loaded on demand): the layout and drawing of a 'This week's most approved' image: the top building's drawing with a NO. 1 stamp, its name, neighborhood and approvals, and the dates. One building only; never a denial.
- api/leaderboard.ts: topHeading and datesLabel, so each board titles its own number one ('Last month's most approved', 'Most approved of all time').
- Leaderboards.tsx: number one's row shows its picture, and a 'Share the top building' button under the list makes the image with the same share code as matches (share sheet on phones, download on computers), with the link to the building. Nothing is offered when no building qualifies, or when the top building isn't known to this copy of the app, so a runner-up is never passed off as number one.
- Tests: topCard.test.ts (layout, no denials, no other building, long names, singular), leaderboard.test.ts, share.test.ts, Leaderboards.test.tsx, and a browser check that the downloaded file is a real 1080x1350 PNG.
- Looked at the real image for a week board and an all-time board with one approval.
- Main script: 95.3 kB gzipped of the 100 kB budget.

## 2026-12-12: T051 Save the dating profile to the account, all but its name
- Decision: the profile's name is not sent. API.md promises that nothing typed by players is stored, and the name is the one free-text field, so it stays on the device. A profile arriving on a new device shows as 'Anonymous admirer' until a name is typed there. Everything else in a profile is picked from lists.
- src/game/profile.ts: profiles carry the time of their last edit; a record for the account (list picks plus that time, or a note that the profile was deleted); parseProfileRecord rebuilds a record from known fields; newerRecord (the newer edit wins, a tie keeps mine); localRecord and applyRecord for the device.
- src/api/sync.ts, useProgressSync.ts, App.tsx: the record goes out with each save and the account's record comes back; editing or deleting the profile schedules a save. A reset leaves the profile alone.
- worker: a profiles table of its own (no migration needed), checked with the same parseProfileRecord, newer edit wins in the database too, a time in the future is pulled back to the server's clock. PUT refuses a record that doesn't check out.
- You page: signed-in players are told what is saved and that the name stays on the device.
- API.md and ACCOUNTS.md describe all of this.
- Tests: profile.test.ts (rules), sync.test.ts, worker/progress.test.ts (route, against a real local database, including that no name is stored), useProgressSync.test.tsx (app), and a two-device browser check.
- Not checked: a real BuildSD sign-in or a real Cloudflare database.

## 2026-12-12: T026 Announce swipe results to screen readers
- src/game/announce.ts: the sentence for each swipe, as a pure function: what happened ('Denied Lorem Lofts.', 'Approved ... No match this time.', 'It's a match: it approved you back.'), how many approvals are left after an approval, and what's next ('Next: Ipsum Commons, Hillcrest.') or why the day is over.
- App.tsx: one polite live region, hidden from sight, that holds the last sentence. The approvals counter in the top bar is no longer a live region of its own, so nothing is read twice.
- Tests: announce.test.ts for the wording, and App.test.tsx for the region after buttons, arrow keys, a match and both ways the day ends. A browser check that looked for '9 approvals' now asks for that exact text, since the hidden sentence contains it too.
- Not checked: with a real screen reader (VoiceOver or TalkBack).

## 2026-12-12: T027 Second thoughts: undo the last denial, once a day
- src/game/game.ts: undo() takes back the last swipe if it was a denial, once per local day. An approval can't be undone, so nobody can re-roll a match. The building returns to the top of the deck in the place it already had among today's buildings, so it works after the day's last building too. No approval is handed back.
- GameState gains two optional fields: last (the most recent decision) and undo (today's undo and whether its building was decided again). Both are dropped at midnight.
- All-time totals only go up: a denial that was taken back stays in the all-time denied count. That keeps merging two devices' totals (larger of each) correct.
- src/game/merge.ts: the undo is one a day for the player, not per device; the later of two last swipes wins. Still the same result in either order and when repeated.
- worker/progress.ts accepts and rebuilds the two fields. worker/swipes.ts: an approval now replaces the same player's denial of the same building on the same day (never the other way), and a second database trigger moves that day's count from denials to approvals. API.md describes both.
- UI: an Undo pill beside the building counter right after a denial; 'Back on top. That was today's undo.' once used; the card flies back in (not under reduced motion); its own sound; an Undo button on the two end-of-day screens when the day's last building was denied; screen readers are told which building came back; keyboard focus moves to Full profile when the button disappears. The intro's last step mentions it.
- Tests: rules, merge, server parse, swipe replacement against a real local database, a two-device run, App tests, three new entries in e2e/screens.ts and a real-browser play-through.
- Unclear and decided: the task said 'next to Approve/Deny'. A fourth button didn't fit at 320px, so Undo sits on the counter line just above them.

## 2026-12-12: T029 Building of the day
- src/game/featured.ts: buildingOfTheDay(buildings, day) picks one building per local date, the same for every player. It depends only on the date and on which buildings exist, not on their order in the list.
- The days are dealt out in rounds as long as the list: every building gets one day per round, and a building always waits more than half the list's length before its next turn (at least 101 days with 200 buildings). Each round is reshuffled. Adding or retiring a building deals the days out afresh.
- deck() puts it first, ahead of the usual order (unseen first, then longest ago). It is skipped for a player who already matched with it, and nothing takes its place. A building brought back by Undo goes above it.
- UI: a 'Building of the day' tab on the bottom-left of the card's picture, and a line in its full profile ('First in everyone's deck today.').
- Tests: the pick (same for any list order, one day each per round, the minimum wait, 0/1/2 buildings, a pinned sample), its place in the deck, App tests, and a real-browser check of the tag's position.
- Decided: the pick gives no gameplay bonus; it is a shared talking point. A first version reshuffled whole rounds, which let a building come up twice within a few days where two rounds met; the two-halves rule replaced it.

## 2026-12-12: T060 Play inside a sandboxed frame
- Found by loading the build inside a frame with sandbox='allow-scripts' (how embedded previews run): the game played, but registering the service worker threw an uncaught SecurityError, because in such a frame even reading navigator.serviceWorker throws.
- src/registerServiceWorker.ts now catches that. Unit tests cover it (and fail without the fix).
- e2e/sandbox.spec.ts plays intro, deny, undo, full profile, approve and the portfolio tab inside such a frame and fails on any uncaught error. It leaves service workers on in the test browser, since the other checks' 'block' setting hides the real refusal. Checked that it fails without the fix; 12 of 12 runs pass with it.
- Storage and address changes were already handled: nothing is remembered and the address doesn't follow the open profile, but the game plays.

## 2026-12-12: T061 Room in the main script, and two phone fixes
- The Portfolio, Leaderboards and You pages now load on demand (src/components/lazyPage.tsx), like the team page already did.
  The main script drops from 97.5 kB to 92.8 kB gzipped, against the 100 kB budget.
- The game fetches those pages 800 ms after the deck appears, so a tab still opens without a wait. Offline play still works:
  the browser check now opens Portfolio and You with the network off.
- If a page can't be fetched, the player sees 'Couldn't load this page' with Try again, then 'Reload the game' on a second failure.
- Phone fixes: touch-action: manipulation stops double-tap zoom on fast taps; text-size-adjust: 100% stops iOS enlarging text in
  landscape; mobile-web-app-capable added for Android home-screen installs.
- Tests that render <App> preload the pages first (preloadPages). Two layout checks now wait for the page before measuring it.
- Not checked on a real phone.

## 2026-12-12: T062 A portfolio grid without gaps
- The portfolio used one row group per rarity. With a few matches that left a column of single tiles with the right half empty.
  It is now one grid, rarest first and the newest match first within a rarity (rarestFirst in src/game/portfolio.ts).
- Each tile wears its rarity tag, like the cards in the deck. The stats box above already counts each rarity.
- On 320px phones the count drops under 'Your portfolio' whole; before, both broke onto two lines.
- Found by looking at pictures of all 34 screens at 390px, a sample at 320px and at desktop width. Nothing else needed fixing.

## 2026-12-12: T063 Tests that don't depend on the real building list
- 20 test files imported src/data/buildings.json, and the browser checks played it. Replacing the samples with real
  buildings would have failed dozens of checks (counts like 'Building 1 of 10', sample names, neighborhoods).
- Tests now import src/test/buildings.json, a fixed copy of the ten samples. The browser checks build with
  FIXTURE_BUILDINGS=1 (playwright.config.ts), which makes vite.config.ts ship that file in place of the real list.
  A real deploy never sets it; the build prints a line when it is set, and every fixture building is marked as a sample.
- src/data/schema.test.ts and ids.test.ts still check the real list (valid, ids agree with building-ids.json).
- Proved by swapping in 60 different buildings with all ten samples retired: check-data, 576 unit tests, the build and
  102 browser checks all passed. The real list was then restored unchanged.

## 2026-12-12: T064 Import buildings from a spreadsheet
- npm run import-buildings -- sheet.csv reports what a spreadsheet would add or update and lists every problem by row.
  With --write it updates buildings.json and building-ids.json, and only when every checked row is valid.
  --retire-samples takes the ten sample buildings out and marks their ids retired.
- Rules are in src/data/importBuildings.ts (pure, 100 tests); scripts/import-buildings.ts reads and writes the files.
- A row goes in only once a person has put something in its 'checked' column (CONTENT-GUIDE.md: a human checks every
  real building). The import never fills in or rounds a fact: '85 ft', 'about 120' and '100-120' are problems to fix.
- Ids stay permanent: made from the name on first import; a row that looks like an existing building under a new name
  (same address and article) is refused until its id is put in the id column.
- buildings-template.csv has every column and one example row that can't be imported. IMPORTING.md is rewritten around it.
- schema: architect is now optional, since not every article names one. The profile already skipped empty spec rows.
- vite.config.ts: the building list is always built as its own file. With a very short list (2 buildings) Vite folded it
  into the script and the build failed; found by importing 2 rows with the samples retired.
- tsconfig: scripts/*.ts are type-checked now, and .ts import extensions are allowed (Node needs them to run the scripts).
- Tried on a made-up export (BOM, CRLF, quoted commas, quotes and line breaks): dry run, problems, --write, --retire-samples,
  then check-data and a build. The real list was restored afterwards. Not tried on a real BuildSD spreadsheet.

## 2026-12-12: T065 Photos wherever a building's picture shows, with a fallback
- Photos only showed on the deck card and in the full profile. Portfolio tiles, the match screen, end-of-day thumbnails
  and the leaderboard's top row drew the illustration even for a building with a photo.
- New src/components/BuildingArt.tsx: the first photo, or the illustration when there is none or it can't be loaded.
  All of those places use it. Tiles fetch their photo only when near the screen.
- A missing or unreachable photo used to show the browser's broken-picture icon and its description as text. Now the
  full profile's carousel drops it and shows the next photo; with none left, the illustration stands in.
- Share images are still drawn from the illustration, kept hidden in the page beside the photo. Using the photo there
  needs a decision on credits and on where photos are hosted (a photo from another address can't be drawn to a canvas
  without that host's permission), so it is left as a task.
- e2e/helpers.ts openWithPhotos gives three sample buildings made-up photos, one of them missing; four screens and two
  play-through checks use it. Seen at 390px.

## 2026-12-12: T066 The portfolio at 200 buildings
- Swapped in 200 made-up buildings across 30 neighborhoods (the real list was restored afterwards) and opened a saved game
  with 60 matches, a 23-day streak and 25 buildings seen today, at 320 and 390px.
- Deck ready in about 0.1 s and a swipe in under 0.1 s on this machine; no errors; no sideways scroll; the list is one
  158 kB file (11 kB compressed for this repetitive test data; real text will compress less).
- Fixed: tiles in the same row had different heights when one name wrapped to more lines. Fixed: 'All time: 310 approved,
  1241 denied' now reads '1,241'.
- Seen and left alone: a three-line name on a deck card still fits at 320px; 27 neighborhood chips scroll sideways in one row.

## 2026-12-12: T067 A keyboard shortcut for Undo on a computer
- Z, Ctrl+Z or Cmd+Z presses Undo (useUndoKey in src/components/Deck.tsx), on the deck and on the end-of-day screens,
  with the Undo sound. Off while a dialog is open, while a card is flying away, and when typing in a field.
- The Undo button shows a small Z keycap wherever the Deny and Approve buttons show their arrow keys (wide window, mouse).
- Three unit tests and one more step in the 'on a computer' browser check. Seen at 1280px.
- Also on this branch's record: the full-stack check of the leaderboard server was rerun on the local Cloudflare runtime
  with a real local database after the tab bar, undo and profile sync were added: 25 of 25 passed (not a repo test).

## 2026-12-12: T068 Offer to install the game (Add to Home Screen)
- src/install/install.ts: catches the browser's install offer as the page loads (and holds back Chrome's own banner, which
  would slide over the tab bar), and works out how this device installs: a prompt, the iPhone steps, already installed,
  or not at all. Nothing is offered inside a frame, where installing would install the page around the game.
- You page, under Settings: an Install button where the browser offers a prompt, 'Installed. Look for Curb Appeal on your
  home screen.' afterwards; on an iPhone or iPad, 'In Safari, tap Share, then Add to Home Screen' with Safari's Share icon.
- End-of-day screens: one dashed line, 'Back tomorrow? Install Curb Appeal...', with the button or the steps, and an x that
  hides it for good on this device (curb-appeal:install-tip). The You page keeps offering it.
- 17 tests of the rules, 6 of the screens, 4 new entries in e2e/screens.ts and a play-through check. The main script grew
  from 93.3 to 94.3 kB of its 100 kB budget.
- Not tried on a real phone: headless Chromium never offers to install, so the checks send the browser's event themselves,
  and the iPhone screens run in Chromium with an iPhone's user agent.

## 2026-12-12: T069 Tell players what is kept about them
- The foot of the You page now says: 'Your swipes are counted for the leaderboards with nothing that says who you are: no
  name, no email. Your portfolio and dating profile stay on this device unless you sign in.' It matches API.md's 'Not
  stored anywhere' list.
- The first sentence only shows in a build that reports swipes; 'unless you sign in' only where sign-in is set up; a
  signed-in player whose progress is saved doesn't get the second sentence, since the account section already says where
  things are kept.
- Tests for the three cases.

## 2026-12-12: T070 A crash screen instead of a blank page
- src/components/ErrorBoundary.tsx wraps the whole app (src/main.tsx). A bug that throws while a screen is being drawn used
  to leave an empty cream page with no way forward; now it says 'Something broke. Reload the game to carry on. Your
  progress is saved.' with a Reload button.
- Seen in a real browser: the check breaks number formatting after the game is open, the next screen to draw fails, and
  the crash screen shows. It is in e2e/screens.ts, so the layout and accessibility checks cover it.

## 2026-12-12: T071 A phone held sideways, and tablets
- Looked at intro, deck, full profile, portfolio, You and the end of the day at 844x390, 667x375, 768x1024 and 1024x768.
- Tablets are fine both ways: the game is a phone-wide column in the middle of the screen.
- A phone on its side was not: a third of a card showed, and Approve and Deny were below the bottom of the screen. It now
  gets 'Turn your phone upright. The cards need the height. Your place is kept.' (index.html and 'Sideways phone' in
  src/styles.css), and the game is exactly as it was when the phone is turned back.
- Only short, wide touch screens are asked: not tablets, not a short window on a computer, and not an upright phone with
  its keyboard up (never 560px wide). Two browser checks.
- Not built: a real sideways layout. The installed app is already locked upright by its manifest.

## 2026-12-12: T075 Find a neighborhood among many
- With more than 8 neighborhoods the filter row shows All, the 7 with the most matches, and a 'More' chip counting the
  rest. 'More' opens a sheet listing every neighborhood A to Z with its count; picking one filters the grid and the stats
  as a chip does, and the row then shows it as chosen in the last place. With 8 or fewer the row is unchanged.
- The rule is filterChips in src/game/portfolio.ts. Tests with 30 neighborhoods; the sheet is in e2e/screens.ts (the ten
  sample buildings are in ten neighborhoods). Seen at 320 and 390px.

## 2026-12-12: T074 Mark today's matches in the portfolio
- A portfolio tile for a building matched today wears a green 'New' tag at the top left, opposite the rarity tag, until
  midnight. It uses the same rule as the end-of-day screen's list of today's matches (daySummary), so nothing new is saved.
- The order stays rarest first. Three tests with a fixed clock, and a screen in e2e/screens.ts. Seen at 390px.

## 2026-12-12: T072 Say so when a match is the building of the day
- Matching with today's building of the day shows its 'Building of the day' tab on the match screen and on the shared
  'It's a match' image, and the share text reads 'I matched with today's building of the day, <name>, on Curb Appeal'.
  Any other match is unchanged.
- Caught by looking at it: the tab's small star was stretched to fill the match picture, because the picture's style
  applied to every drawing inside it. The style now applies to the picture only, and the 'match' screen check measures
  the tab and the picture.
- Tests for the text, the image layout, the match screen and the app; the share-sheet browser check now expects the new
  text for the day's first card. Seen at 390px, and the downloaded image was opened.

## 2026-12-12: T073 Streak milestones
- src/game/game.ts: streakMilestone(count) names the day a streak reaches 7, 30, 100 or 365 days ('a full week', 'a whole month', 'triple digits', 'a full year'); null on every other day.
- End-of-day screens say '7 days in a row: a full week. Swipe tomorrow to make it 8.' on those days and read as before otherwise.
- The closing sound on a milestone day is 'success' in place of 'dayOver'. It plays once, when the day ends. When the last approval is a match the match fanfare plays instead, as it always has.
- Tests: the rule, the end-of-day line and the sound; a browser screen for a 7-day streak. Looked at 7 and 365 days at 320 and 390px.

## 2026-12-12: T076 Show the player's own matches on the leaderboards
- Leaderboards page: a building already in the player's portfolio wears a small 'In your portfolio' mark (a tick plus the words) under its neighborhood.
- Worked out on the device from saved progress (App passes the matched ids); nothing more is sent to the API, and the API's replies are unchanged.
- Tests: matched and unmatched rows, a player with no matches, the whole app with saved progress; the 'leaderboards' browser screen expects three marks. Looked at 320 and 390px.

## 2026-12-12: T077 Open the full profile from the keyboard
- Deck: on a computer the Up arrow opens the top card's full profile (Escape already closes it), with the same tap sound as tapping the card. A held key opens it once, and the key does nothing while a card is flying away or a dialog is open.
- The 'Full profile' button shows an ↑ keycap wherever Deny and Approve show theirs; it is not part of the button's name.
- Tests: opening and closing, held key, a card in flight (with motion switched on for that test), the keycap; one more step in the 'on a computer' browser check. Looked at 1280px.

## 2026-12-12: T078 A first screen before the game's code arrives
- index.html draws the top bar's 'Curb Appeal' and a 'Loading buildings…' line itself, styled by the game's stylesheet, so a slow connection shows the game's name instead of an empty page.
- It is the same screen as BuildingsLoader's loading state (a unit test compares the two), so nothing jumps when the game takes over. If the line was already showing, the game's copy does not fade in a second time (BuildingsLoader's 'waited').
- While loading, the name is the screen's heading (the accessibility sweep asked for one); a failed load keeps its own heading.
- With scripts off: 'Curb Appeal needs JavaScript', and no loading line.
- Browser checks: the script held back for 1.5 s, JavaScript off at 320px, and the first screen is in e2e/screens.ts (layout and accessibility). Looked at 390 and 320px.

## 2026-12-12: T079 The phone's Back button closes what is open
- src/back/backStack.ts: each open thing (a page other than Swipe, a sheet over it) gets one history entry of its own, added when it opens. Back takes the top one off and the game closes the topmost open thing. Closing it another way (its button, Escape, the backdrop) steps back over its entry, so Back never needs a second press.
- Entries are only added after a tap, never by themselves after a Back press: Chrome skips entries a page adds without the player touching it. For the same reason a profile opened straight from a link may let Back leave the game in Chrome on a phone; the browser check (page.goBack) cannot see that rule.
- Dialog registers itself, so every sheet (profile, match, sign-in, intro, neighborhood list) is covered, and so is the profile editor. From Portfolio, Leaderboards or You, Back returns to Swipe; from the team page, to You.
- The address stays in step when Back or Forward lands on an entry with a building in it (Address.onMove).
- Where the browser refuses history changes (some embedded frames) it switches itself off.
- History changes settle at the end of the task that opened or closed something. A first version waited for a timer, and its late step back cancelled a reload in an existing browser check.
- Tests: 11 for the history rules against a small fake browser, 3 for the hook, 9 in the app; two browser checks with page.goBack(), including 'closed with Escape, then one Back leaves the game'. Checked that a scrolled Portfolio does not jump when a sheet closes either way.

## 2026-12-12: T080 Link previews that name the building
- worker/sharePage.ts: /b/<building id> is a small page of its own. Its og: and twitter: tags carry the building's name ('Jacaranda Flats on Curb Appeal') and the start of its bio, so a link posted in Discord previews as that building; a person's browser is sent straight on to the game with the profile open (/?b=<id>). The picture is the game's og.png, or the building's first photo at a full https address. functions/b/[id].ts is the Pages adapter and public/_routes.json now sends /b/* to it.
- Changed from the task as first written (rewrite the game's own page when it has ?b=): that would have put a Function in front of every page load, which API.md deliberately avoids, and a fault in it could have taken the game down. With a separate address the game's page stays a plain file. The task's 'Done when' line was updated to match.
- The game's Share and copy-link buttons post /b/<id> where the site has share pages (a build with the API), and /?b=<id> as before where it has none (VITE_API=off, the phone preview). The address bar still shows ?b=, and old ?b= links still work.
- An unknown, retired or malformed id is sent to the front page. Names and bios are escaped.
- Tests: 13 for the page and its handler; link format; the app choosing the format. Browser checks serve the real page for /b/* and follow a shared link into the game. Also run in Cloudflare's local runtime: the page, HEAD, an unknown id (302), and a real browser following /b/jacaranda-flats to the open profile and pressing Back.
- Not checked: how Discord itself draws the card (needs the real site).

## 2026-12-12: T081 Tell a friend about the game
- You page, Settings: a 'Share Curb Appeal' row. On a phone it opens the share sheet with one line about the game and the game's address; on a computer, or where there is no share sheet, it copies the address and says 'Link copied'.
- The address is the game's own with nothing on it (src/share/link.ts, gameLink): no building, nothing about the player.
- Tests: the share helper with a fake share sheet and a fake clipboard; the app copying the plain address while the address bar is on a building; the You page screen in e2e/screens.ts expects the row. Looked at 320 and 390px, and read the copied address back in a real browser.

## 2026-12-12: T082 Windows high-contrast mode
- Looked at all 47 screens with forced colours on (SHOTS_CONTRAST=1 npm run shots, new). Text, borders, buttons, stamps, focus rings and the drawings all survive it. What vanished was every 'chosen' state that was shown by a filled background alone: pressed filter chips (Portfolio, Leaderboards), the chosen row in the neighborhood list, the current tab, chosen answers and 'looking for' options in the profile editor, the chosen avatar's ring (a shadow), the sound switch when on, and the 'looking for' tags (dark pills that became bare text).
- src/styles.css, one block at the end: chosen things take the system's highlight colours, the chosen avatar gets an outline, tags get a border, and a carousel's bars show which photo is up.
- The land-use colour edge on cards and leaderboard rows is dropped by this mode; it was decoration, and the type is always written out as well.
- Browser check: with forced colours on, the current tab, a pressed chip and a chosen answer differ from their neighbours, and the chosen avatar is outlined.
- Full-page screenshots drop forced colours in Chromium, so the pictures were taken with a tall window (SHOTS_HEIGHT) instead.
- Not checked on a real Windows machine.

## 2026-12-12: T083 Leave Back alone when the game is shown inside another page
- browserBackStack() returns null when the window is not the top one (or may not look at its parent), so the game adds no history entries and never calls history.go() there. App already treats a null stack as 'no Back handling'.
- Why: in a frame the history is shared with the page around it. Stepping it back after closing a sheet could take the player out of a preview or an embed.
- Tests: a fake window that is the top one, one that is framed, and one whose parent may not be read.

## 2026-12-12: T084 Nothing can be dragged sideways while the game animates
- Found in the phone preview: when a match's APPROVED stamp came down (it starts at 2.4x its size) the match sheet was wider than itself for about half a second, so it showed a sideways scrollbar and could be dragged sideways. The intro sheet did the same.
- Fix: sheets and the match screen never scroll sideways (overflow-x: hidden on .sheet and .match).
- New browser check e2e/motion.spec.ts runs with animations on and watches every frame for a scrolling area, or the page, wider than itself, through the intro, a match, a profile, a denied card, changes of page and the end of the day. It failed on the old styles (div.match and div.sheet.intro) and passes now; 4 repeats passed.
- That fix also made the layout check stricter inside sheets (it used to skip anything inside a box that scrolls sideways), and it found the intro's APPROVED stamp cut off at the right edge of a 320px phone. The two stamps now shrink with the screen (viewed at 320 and 390px).
- AGENTS.md: new animations get a step in that check.

## 2026-12-12: T085 A quick flick swipes the card
- Before, only distance counted: a card had to be dragged 110px before letting go decided it, so a short quick flick sprang back.
- swipeFeel.ts: releaseSpeed() measures the sideways speed over the last 100ms of the drag (0 if the finger had come to rest), and releaseDecision() decides: past 110px as before, or a flick of at least 36px at 0.5px/ms or faster that is more sideways than down. A quick flick back toward the middle from past 110px is a change of mind and decides nothing.
- Deck keeps the last 8 pointer positions; a pointercancel (the phone took the drag over) never counts as a flick.
- Tests: 9 unit tests for the two functions; a browser check drags 70px slowly (springs back), flicks 70px left (denied) and right (approved); 5 repeats passed.
- Not tried on a real phone: the speed and distance numbers may want tuning by feel.

## 2026-12-12: T086 The game holds up with the text size turned up
- Tried every screen with the browser's text size at 125%, 150% and 200% (root font 20, 24 and 32px) on 320 to 430px phones. Found cut off or too wide: the top bar, the Deny / Full profile / Approve row, the match's APPROVED stamp, the intro's stamps, odds and big number, tab labels and the portfolio count, portfolio tiles and rarity counts, page and sheet titles, the account row on the You page, a long answer chip, and the team summary and table.
- Fix: text in bars, buttons, stamps and counters is now min(its usual rem size, a share of the screen's width), where the share is what that size takes on a 320px phone at the usual text size. So nothing changes at the usual size on phones 320px and wider, and it grows with the setting only while it fits. Everything meant for reading still grows all the way. Tiles and titles may wrap; the account row's button drops below its words when it has to.
- Form fields were fixed at 16px; now max(16px, 1rem), so they grow too and iOS still doesn't zoom in on them.
- New browser check in e2e/layout.spec.ts runs every screen at 125% (320 and 430px), 150% (360 and 430px) and 200% (390px). npm run shots takes SHOTS_TEXT=<px>.
- Looked at 24 of the 47 screens at 150% on a 390px phone: nothing overlapping or clipped.
- Not covered: iOS Safari's page zoom (it shrinks the page's width instead, below the 320px these checks start at), and whether Android Chrome's text scaling behaves like a larger root font on a real phone.

## 2026-12-12: T087 The tab's title follows the page, and a robots.txt
- src/pageTitle.ts: pageTitle(view, open building's name). 'Lorem Lofts | Curb Appeal' with a profile open, 'Your portfolio | Curb Appeal' and so on per page, plain 'Curb Appeal' while swiping. App sets document.title from it, so each entry the Back button steps through has a name in the browser's history.
- public/robots.txt allows the site and disallows /api/.
- Why: a Lighthouse run on the production build (phone settings) scored performance 98, accessibility 100, best practices 100, SEO 91. The one failed SEO audit was robots.txt: with no such file the host serves the game's page in its place. Also noted and left alone: about half of the main script is unused on first load (React and the game's later screens), and the 8.5 kB stylesheet blocks first paint by about 150ms.
- Tests: 3 unit tests for the rule, 1 app test that walks a profile and three pages.

## 2026-12-12: T088 A matched building's profile says when you matched
- src/game/portfolio.ts: matchedWhen(state, id, now) gives 'today', 'yesterday', 'Dec 3', or 'Dec 3, 2025' for another year, by the player's own calendar days; null when the building isn't matched or the saved date can't be read.
- ProfileSheet shows '<neighborhood>, matched <when>' under the name; with no readable date it still says 'in your portfolio'.
- Tests: 3 unit tests for the wording, 2 app tests (a match from nine days ago opened from the portfolio; a match made just now).

## 2026-12-12: T089 Room for a thumb on everything tappable
- New browser check e2e/targets.spec.ts: on every screen at phone size, each button, link, chip and switch has to answer a touch 19px above, below and beside its middle (a 38px target or better). It touches those points with elementFromPoint instead of measuring the drawn size, so an invisible touch margin counts and a neighbour that steals the touch is caught. Links inside a sentence are exempt.
- It found these drawn small with no margin: the game's name in the top bar (25px tall), neighborhood and answer chips (33px), text buttons like 'See the leaderboards' (31px), 'Reset progress' and the leaderboards' link buttons (25px), the install tip's close (36px), and Undo (38px with its old margin).
- Fix: those keep their look and get an invisible ::after strip 44px tall (44px square for the tip's close). The neighborhood row has room inside it for the strips (a scrolling row clips what sticks out); answer chips sit 10px apart down the page; the end-of-day rows sit 10px apart so the link and Undo don't take each other's touches.
- Looked at the portfolio, the profile editor and the end-of-day screen at 390px: nothing has moved visibly except those few pixels of spacing.

## 2026-12-12: T090 Screens narrower than any phone
- Tried every screen at 300, 280 and 260px wide. Thanks to the width-capped text sizes from T086 only two things were off: a two-digit portfolio count stuck 1px out of its tab at 280px, and the intro's odds list was cut off at 260px. Both fixed (the count can't pass its tab's edge; the odds list's gaps and padding shrink with the screen).
- The layout check's widths are now 260, 280, 320, 360, 390 and 430px for every screen.
- Why it matters: a folded phone's cover screen is about 280px wide, and Safari's page zoom on an iPhone narrows the page instead of enlarging the text, so 115% zoom on a small iPhone is under 320px.
- Looked at the intro's odds step, the deck, a match and the portfolio at 280px.

## 2026-12-12: T091 ARCHITECTURE.md, a map of what is built
- New ARCHITECTURE.md: a Mermaid diagram of the game, the API, the database, hosting and sign-in as built; what lives in each folder under src/; the API's routes; what the checks cover; what isn't built yet. README.md links to it.
- Checked against the code: the folders, the routes in API.md, that sounds are made in the browser (oscillators, no audio files), and that the dating profile travels with /api/progress.
- Why: the architecture whiteboard made earlier still shows the leaderboard server as designed but not built. This file lives with the code, so agents can keep it current.
- Queued for the agents: T092 your numbers on the You page, T093 photos arriving over the illustration, T094 headroom in the main script, T095 sharing a streak milestone.

## 2026-12-12: T093 The illustration stands in for a slow photo
- Before: a building's photo started as an empty box in the building's colour until it arrived, which on a slow connection could be seconds on every card.
- BuildingArt now times the photo. If it hasn't arrived after 250ms the drawn illustration takes its place (the photo stays in the page, unseen, still loading) and the photo replaces it when it arrives. A photo that arrives sooner never shows the illustration first, so nothing changes on a normal connection. A photo that fails leaves the illustration, as before. Portfolio tiles, whose photos wait until they are near the screen, are not timed.
- Changed from the task as first written: no cross-fade (the photo and the illustration would have to be stacked in every place a picture shows; this swap needs no layout change), and the next card's photo already loads while the top card shows, because the next card is in the page.
- Tests: 4 unit tests (slow, quick, failed, list photo) with a fake clock; a browser check that holds the photo back 1.5s and sees the illustration, then the photo. The profile sheet's photo carousel is not covered: it still starts empty.

## 2026-12-12: T092 Your numbers on the You page
- The You page has a "Your numbers" section: all-time approvals, denials, matches and the longest
  streak, plus "Buildings approve you back N% of the time" once there are 5 approvals ("less than
  1%" rather than 0% when there are matches). Before the first swipe it says what will show up.
- The numbers come from playerNumbers() in src/game/game.ts.
- The longest streak is a new optional `best` on the saved streak, written only while it is longer
  than the streak running (streakOf), so two devices that agree always save the same thing and the
  merge stays order-independent. Older saves start from the current streak.
- mergeProgress keeps the larger record; the API accepts `best` (never shorter than the streak) and
  stores it in the same one form. API.md updated.
- Days played isn't kept anywhere, so it is left out (TASKS.md reworded).
- New browser-check screen "you, with your numbers" uses the largest numbers a long-time player
  could have (10,950 denials, a 365-day record); it fits at 260px.

## 2026-12-12: T095 Share a streak milestone
- On the day a streak reaches 7, 30, 100 or 365 days, the end-of-day screen has a Share button
  beside the milestone line (it moves under the line on narrow screens or with large text).
- The image (src/share/streakCard.ts, tested layout) is a flame on BuildSD's orange, the day count,
  "days in a row", the milestone's words ("A whole month."), the game's name and its address
  (displayAddress in src/share/link.ts). Nothing else about the player.
- shareStreak() in src/share/share.ts shares it like the match image: the phone's share sheet, or a
  download on a computer; the text is "30 days in a row on Curb Appeal: a whole month." with the
  game's link. The drawing code loads only when someone shares.
- Checks: layout unit tests, component tests for the button (milestone vs ordinary day, failure
  message), the milestone screen in e2e/screens.ts shows the button, and a browser check that a
  real 1080x1350 PNG is made.

## 2026-12-12: T094 More headroom in the main script
- Main script: 96.6 kB gzipped before, 89.7 kB after (budget 100 kB).
- Loaded on demand now: the end-of-day screens (lazyPage, inside the existing Suspense), and the
  match screen, a building's full profile, the account sheet and the intro (new lazyOverlay in
  src/components/lazyPage.tsx). App fetches these as soon as the deck is up, so a first match
  shows the moment the card has flown; the other tabs are still fetched 800ms later.
- An overlay renders nothing until its code arrives. If the fetch fails it calls onUnavailable, so
  the app closes it (a failed intro isn't marked as seen) and the next open tries again.
- The match screen picks its own reaction line, so reaction.ts and reactions.ts load with it.
- The leaderboard and team-stats fetch code (src/api/leaderboard.ts, team.ts) loads on first use.
- The service worker already precaches every built file but Firebase, so all of it works offline;
  the offline check now opens a building's profile from the cache.
- New browser checks: the overlay code is fetched before any tap; a sheet whose code failed to
  arrive opens on the next try. Unit tests for lazyOverlay.

## 2026-12-12: T096 Two rough edges from a second look at every screen
- Took every screen again at 390px after tonight's changes (48 screens). Nothing was broken;
  two things looked off.
- You page: the empty share-status line under the profile's buttons kept a full line of height,
  leaving a ~50px gap before "Delete profile". It now takes no room while empty (still in the
  page, so it is announced when it fills in).
- Intro step 3 repeated "10 approvals a day" as its heading under the big drawn "10 approvals a
  day". The heading is now "Denying is free"; the text starts "You get 10 approvals a day", so
  screen readers (the drawing is hidden from them) still hear the count.

## 2026-12-12: T097 A new player's first screen isn't held up by code it doesn't need yet
- Lighthouse (phone settings, a first visit, which opens on the intro) after T094: performance 96,
  largest paint 2.6-2.8 s (2.3 s before T094). The largest thing on screen is the intro's text,
  and the delay was in drawing it: the sheets' code was fetched and run the moment the deck
  appeared, while the first screen was still drawing.
- Tried and dropped: a modulepreload hint in index.html for the intro (first paint got slower,
  1.4 -> 1.7 s), and putting the intro back in the main script (no gain on its own).
- Now: the sheets' code is fetched 400 ms after the deck appears (OVERLAYS_AFTER_MS), and on a
  first visit main.tsx starts fetching the intro's code at page start, alongside the building list.
- Lighthouse after, two runs: performance 97, first paint 1.4 s, largest paint 2.4-2.5 s, blocking
  time 20-50 ms. Main script 89.8 kB gzipped.

## 2026-12-13: T098 A second try at downloading the game's code works in every browser
- GitHub's check on pull request #6 failed two browser checks: after a blocked download, Try again never loaded the page there. Some browsers remember a module that failed to download and fail every later import of its address without fetching it again (the HTML standard allows it), so a plain retry can never work in them.
- New src/retryImport.ts: retryImport() wraps a dynamic import so each try after a failure imports the same file under a fresh address (?retry=1, ?retry=2); onDemand() adds picking the component out. The address comes from the browser's error message, only if it names a file on this site; where it doesn't (Safari), it simply tries the plain import again.
- Used for every page and sheet that loads on demand (App.tsx), the four share images, the leaderboard and team-stats code (main.tsx), and Firebase sign-in (auth.ts, which also forgets a failed download now instead of keeping it until a reload).
- public/sw.js looks a retry's fresh address up, and keeps it, under the file's plain address, so the offline cache still answers it.
- Browser checks: the two retry checks now act like a browser that remembers failures (the plain address never loads). The offline check also asks for a stored script under ?retry=1 with the network off; it fails without the service-worker change.

## 2026-12-13: T099 Chat with your matches, in pre-written lines
- A match offers Say hi, and a matched building's profile offers its chat (Read their message / Continue your chat / See your chat). The portfolio marks matches whose first message is waiting.
- The building writes first; the player taps one of three replies; it types for a moment (none with reduced motion) and answers. An opener, a getting-to-know-you round and a closer, then a sign-off.
- Lines in src/data/chatLines.ts, picked per building from its id so each chat stays the same. Rounds that mention a trait (stage, lots of homes, affordable homes, height) are only used when the data has it. Content rules in CONTENT-GUIDE.md.
- Only the replies picked are saved (curb-appeal:chats), on the device; Reset progress clears them. Not synced to the account yet.
- src/game/chatLog.ts holds what's saved and where each chat stands, apart from the lines, so the main script grows by about 0.4 kB; the lines (4.3 kB) load with the chat sheet.
- New sounds: send (a reply) and message (the building's answer).
- Browser checks: four new screens (chat opened, part-way, finished, a profile with a message waiting) and a chat step in the motion check. Two checks that counted every svg in a portfolio tile as its illustration now look for the illustration itself, since tiles can also carry the new-message badge.

## 2026-12-13: T099 A finished chat gives its reply area to the messages
- Once a chat is over, the reply area drops the height it keeps for three replies, so the messages get the room and the closing note doesn't sit in an empty band.

## 2026-12-13: T100 A first draft of the real buildings, from BuildSD's project pages
- content/buildsd-buildings.csv: 136 buildings in the import spreadsheet's format, every checked cell empty. Facts are copied from the facts list on each BuildSD project page (read with plain curl, under BuildSD's go-ahead for agents that don't train on the site). Parking isn't on the pages, so that column is empty.
- Bios and two prompts per building drafted by AI under CONTENT-GUIDE.md, then checked by script: lengths, the ten questions, every number in the text against the page, and the developer and architect names kept out of the text.
- Suggested rarity with its reason (10 landmark, 29 rare, 40 uncommon, 57 common). Stages: 46 proposed, 46 under construction, 44 complete.
- review notes: 38 rows have no address on the page; 29 have something to double-check, mostly a floor or home count that disagrees with the article. The bios leave disputed facts out. 1452 K Street's year is left empty because the page's 2027 is a placeholder.
- content/buildsd-left-out.csv: the 38 other project pages (10 transportation, 8 parks, 7 multi-building plans, 13 buildings with no floor count).
- The import tool's report accepts all 136 once checked (tried on a copy with every row marked and addresses filled in).
- IMPORTING.md has a section on the draft and how to check it.

## 2026-12-13: T101 The New tag goes once the match has been looked at
- A building matched today wears New in the portfolio until its full profile is opened (from the portfolio, a link, the leaderboards or the day's summary), not just until midnight. Midnight still clears every tag.
- A profile opened before the match doesn't count: the tag is about seeing the match.
- src/game/seenToday.ts keeps which of today's matches were opened (curb-appeal:seen-today), on this device only; a list from an earlier day counts for nothing. Reset progress clears it.
- Unit tests for the rule, the portfolio's tag and the app flow (open, close, reload, reset).

## 2026-12-13: T102 Week-long chats: seven days, three exchanges a day
- A match's chat now lasts a week: seven days of three rounds (21 in all), up from one day of three. Each day has its own heading, ends with a goodnight that teases tomorrow, and day 7 ends with a goodbye.
- The next day opens on the calendar day after the last one was finished, one day at a time: a player who skips a few days picks up where they left off and loses nothing, and nobody can binge the week in one sitting. A day already started stays open past midnight.
- New lines in src/data/chatLines.ts: days 2 to 7 (the morning after, the neighborhood, getting deeper, dreams, meeting the friends, where is this going?), three rounds each, at least three versions per round plus versions for buildings with a trait (under construction, proposed or approved, complete, tall, lots of homes, affordable homes, little parking, commercial or civic). Six sets of goodnights and four goodbyes. Trait lines only go to buildings whose data has that trait, as before.
- A day's first message counts as unread: the portfolio tile says New message, and the Portfolio tab gets a dot (described for screen readers as 'A match sent you a message').
- Chats saved in the old one-day form carry over: one under way carries on, and one that was finished has day 2 waiting.
- Day 1's opener and getting-to-know rounds are unchanged; its closer round 'What are we, exactly?' moved to day 7 and a new closer took its place.
- Unit tests for the unlock rule, the lines, saving and the screen; browser checks for a chat done for today, day 4, and the whole week (the longest chat there is).

## 2026-12-13: T103 Profile answers change the odds
- Each profile answer now changes how likely a building is to approve you back. src/data/tastes.ts says which traits make a building love an answer or, for 4 of the 36 answers, wince at it. Traits come only from the building's data (src/game/chemistry.ts): height, land use, stage, lots of homes, affordable homes, parking, shops, homes ready to move into, built before 1950, and whether it's on the ocean or the bay.
- Each loved answer adds 10% to the chance and each wince takes 10% off, on top of the existing 'your type' bonus (up to 25%), never above 95% (src/game/fit.ts profileBoost and matchChance).
- Balance check on the 136 real BuildSD buildings, after tuning: every answer is loved by 15 to 68% of them, winces hit at most 22%, the average profile gets 11% better odds, 1 in 100 profile and building pairs end up less likely, and no possible profile averages below zero. The parking column is empty for every real building, so the parking answers rely on their other traits until it's filled in.
- The building's full profile now says which of your answers it loves or winces at, and whether your profile makes it more likely, a little less likely, or no more likely to approve you back (no percentages shown).
- The match reaction never praises an answer the building winces at, and talks about a loved answer when there is one.
- The intro, the You page and the profile editor explain that buildings love some answers and wince at a few.
- Tests for the traits, tastes, odds, reactions and profile sheet; a browser check for the profile sheet with loved and winced answers. The screens were built by a helper agent working alongside, and the balance check by another.

## 2026-12-13: T104 A first AI pass over the flagged rows of the BuildSD draft
- The 62 rows of content/buildsd-buildings.csv with review notes or no address were read against their BuildSD pages and linked sources by four Gemini 4 Neon threads working side by side (one branch each, rows split so the edits merged without conflicts), coordinated and merged by Claude.
- Every row's review notes now start "AI pass:" with what changed (old → new) and what a person still has to decide. No checked cell, id or name was touched; every row is still 37 columns.
- 26 missing addresses filled in and 6 existing ones corrected or completed (8th Avenue Family Housing had another project's address) from linked sources (planning reports, city and housing-commission documents, developer and leasing sites). 9 rows still have no address because no source states one: 1st and Island, Beyer Boulevard TOD, Columbia & A, K-Elevate Hotel, La Semilla, Le Parc, Monte Vista, Pinnacle Pacific Heights, Terminal 2.
- Notable fact changes: The Haven on Palm (now under construction, 50 homes all affordable), SDSU Senior Living (proposed, not under construction; the unsourced 250 affordable homes removed), Palm City Transit Village (79 homes, 78 affordable, not senior housing), Horton Campus Tower One and 444 West Beech (mixed-use), SDSU Life Sciences and Triton Center (civic), Maeve North Park (9 stories), Idaho 24+2 (24 homes).
- Rarity follows the draft's own rule after the fixes: SDSU Life Sciences, Triton Center and The Haven on Palm went from common to uncommon. SDSU Senior Living keeps uncommon ("all homes affordable") although its affordable count is now empty; left for a person.
- Some fills come from weaker sources and are called out in their notes: Le Parc's 95 ft height (a LinkedIn post about "some" of its buildings), Palomar Point's address (found by search), Kettner Crossing Phase 2's "address" (a street corner, not a number), 1452 K Street's developer (LinkedIn).
- Not changed: the 74 rows without review notes, photos, parking. A person still checks every row and signs it off in the checked column before it can be imported.
- Afterwards, at the owner's request: the three SDSU buildings got addresses by locating each site from SDSU, CSU trustee and tax-credit documents and looking up the address at those coordinates. SDSU Avalon (9400 Sycamore Street) and SDSU Chelsea (2215 Coffeeberry Road) are addresses the city has assigned; SDSU Life Sciences (5596 Canyon Crest Drive) is interpolated from the street's address range, since campus buildings get no city number of their own. Each row's notes give the coordinates and sources.
- 17th & Imperial's 100 vs 101 homes isn't a manager's unit: the city's permit record lists 12 very-low-income and 89 market-rate homes (101) while its own description says 100 units. Cells left for the owner to decide; the permit also gives 1701 Imperial Avenue.
- Kettner Crossing Phase 2's address is its cross streets (owner's call). The open disagreements are collected in a shared doc for the owner and Max to reconcile.

## 2026-12-13: T105 The owner's decisions on the BuildSD disagreements
- The owner and Max filled in the Decision column of the shared "disagreements to reconcile" doc; those decisions are now in content/buildsd-buildings.csv. 27 rows changed, and each one's review notes end with "Owner's decision (Dec 2026):" and what was decided. No checked cell, id or name was touched.
- Facts: Citizen M 17 stories (so rare → uncommon by the rule), Vadara West 7, Ventana Al Sur 5; 17th & Imperial 101 homes, Brickhouse North Park 76, Monte Vista 60, Idaho 24+2 26; Ancora 0 affordable; Kettner Crossing 2,200 sq ft of office space; Goldilocks 0 parking; City College Student Housing opens 2028; Stonecrest's year emptied.
- Stages: Alvarado Creek is under construction; Brickhouse North Park, Serenade on 43rd and Triton Center are complete; 17th & Imperial is stalled (status proposed, per the stage mapping above); SDSU Senior Living is under review, residential, so common.
- Rarity by the owner's call, not the rule: La Semilla (mixed-use) and Millenia Library (civic) are rare.
- Names and addresses: E Street TOD's address is its two parcels, 707 F Street and 750 E Street; developers ArtHaus Partners (1452 K Street, Riaz Capital's new name), Holland Partner Group (Kettner Crossing Phase 2), Hub & Spoke Communities (Niima Outpost); architect JWDA Architects (Mirka Tower).
- Bios and answers that quoted a changed fact were updated: Citizen M (17-story), Brickhouse (76 apartments, now leasing), Alvarado Creek and Triton Center (no longer under review or almost done), Cortez Hill (25% of median income), Kettner Crossing (eighth-floor BBQ), 17th & Imperial (101 homes).
- Le Parc ("95 ft, but check the permit"): the city's open permit data has its building permit, PTS-695615 at 2820 Polk Avenue, for an 8-story, 32-unit building with 5 affordable, which matches the row. The data has no height, so 95 ft still rests on the LinkedIn post. The address 2820 Polk Avenue was filled in from that permit, so 8 rows now have no address.
- 17th & Imperial, checked in the city's data (updated Dec 11, 2026): the permit is still Application Expired, nothing new has been filed on the parcel, and the project dropped out of the city's Downtown Development Activity Log between July 2025 and January 2026.
- Left for the owner: the Barrio Logan Integrative Medicine Clinic's land use was decided as "Healthcare", which isn't one of the game's land uses (residential, mixed-use, commercial, civic, park), so it stays commercial for now. Bella Mar's developer stays "Red Tail Acquisitions" (the decision said "Red Tail"). Whether cross streets are fine as addresses had no decision.
- Not changed: decisions that kept the CSV's value. The city's July 2026 downtown log gives 444 West Beech 492 homes and 26 affordable; the decision there was "unknown", so its homes stay empty.

## 2026-12-13: T106 A healthcare land use
- The owner asked for a healthcare land use, for the Barrio Logan Integrative Medicine Clinic, which was decided as "Healthcare" in the disagreements doc (T105). It's now a sixth land use (src/data/schema.ts) labelled Healthcare.
- Its colour is a purple, #8E5CB5 (src/theme.ts and src/styles.css). The other five are BuildSD's map colours; the map has no healthcare colour, so this one is ours, picked to stay apart from them. Easy to swap in both files if BuildSD has one.
- It's a trait (src/game/chemistry.ts), so answers can love it: "brings the block together" now loves healthcare buildings as well as mixed-use, civic and parks. The "I'm not an apartment building" chat round also fits them. It shows up as a chip in Looking for, in the portfolio's land-use counts and the leaderboards' building types, and in the match confetti.
- The importer takes "healthcare" and "health care". The facade drawing has no special detail for it, unlike civic's columns and storefronts' shop windows.
- The clinic's row now says healthcare and stays common: the draft's rarity rule only lifts civic buildings.
- 444 West Beech: 492 homes and 26 affordable, from the city's July 2026 Downtown Development Activity Log; the owner checked them on the city's downtown development map. Its Dealbreaker answer no longer says the home count isn't public.

## 2026-12-13: T106 follow-up: a cross sign on healthcare facades
- At the owner's request, the facade drawing (src/components/Facade.tsx) puts a cross sign near the top of a healthcare building's wall, the way civic buildings get columns. The cross is in the healthcare purple on the wall colour with an ink border, not red on white, since the red cross is a protected emblem.
- The sign shrinks to fit a one-story building and sits over the top windows of a tower. src/components/Facade.test.tsx checks that only healthcare buildings get it and that it stays on the wall of a one-story building.

## 2026-12-13: T105 follow-up: 444 West Beech's retail space
- At the owner's request, 444 West Beech's commercial space is 6,872 sq ft, the retail figure in the city's July 2026 Downtown Development Activity Log (project 1143931), the same source as its 492 homes. Its answer 1 already mentions two ground-floor retail spaces.

## 2026-12-13: T107 Gaylord Pacific counts as on the bay
- Gaylord Pacific's neighborhood is now Chula Vista Bayfront instead of Chula Vista (owner's call). The game's bayfront list already had that name, so the hotel now counts as on the bay for profile answers about the bay (ocean breeze, biking the bayfront). The other five Chula Vista buildings are inland and keep plain Chula Vista. Its bio already said it's on the Chula Vista Bayfront; its review notes record the decision.
- In the portfolio filter and the leaderboards it shows as its own neighborhood, Chula Vista Bayfront.
- SDSU Mission Valley: Senior Living was already common, from the owner's decisions in T105.
- A test shows Chula Vista Bayfront counts as bayfront and plain Chula Vista doesn't.

## 2026-12-13: T108 Browser checks on a port you choose
- playwright.config.ts reads E2E_PORT (default 4173), so agents in separate worktrees can run `npm run e2e` at the same time.
- AGENTS.md mentions it next to the e2e check.

## 2026-12-13: T109–T115 A parallel pass by seven helper agents, each in its own worktree
- T109 docs: the nine user-facing docs checked against the code. Fixed in API.md (six building types; the "later" chat
  section is about live AI chat), DEPLOY.md (Leaderboards is a tab; what loads on demand; shared links use the site's
  own address, so there is nothing to paste into the share code) and ACCOUNTS.md (sign-in opens from the You page).
  Older entries in this log that are now out of date are left as history: the "put the URL in shareText()" reminder,
  retention and leaderboard periods described as open, "five broad categories", "T040 is still open".
- T110 API: POST /api/swipes and PUT /api/progress now require application/json, which stops another site posting
  swipes through its visitors' browsers. Google key outages fall back to the last good keys for 1 hour, with retries a
  minute apart. Limits, replays, token checks, the team list, SQL and the secret check held up under review.
- T111 leaderboards: the score no longer leaves the server. With approvals and a score for every building type, the
  site average could be solved for, then each listed entry's swipes and denials. Boards arrive in ranked order.
- T112 rules: a streak whose last day is "tomorrow" (flew west, clock set back) counts as today instead of restarting;
  saves like `totals: null` or `matches: [null]` start fresh instead of crashing; an undone building that was retired the
  same day no longer leaves a card that refuses every swipe; a seeded test covers merging.
- T113 reactions: 34 of 36 profile answers have their own match-screen line (was 13); templates go from 3 to 7.
- T114 chat: 59 new rounds (42 generic, 17 for a trait), added at the end of their lists so chats under way don't change.
- T115 parking: all 136 BuildSD pages read. 17 rows have a count with the quoted phrase in review notes; 39 were skipped
  as vague or the wrong scope, with the reason noted. None of the 8 rows without an address has one on its page; 6 got an
  owner-to-confirm suggestion from an official source, 2 (Beyer Boulevard TOD, K-Elevate Hotel) got none.
- Not fixed, for whoever picks these up:
  - Merging three devices is not associative once together they have seen more than 40 buildings (the cap keeps approved
    buildings, then the lowest ids). Limits hold and no match is lost; the undo offer can differ by sync order.
  - Changing the phone's clock back a day gives a fresh day of approvals. Fine for a local game; the server's own limits
    don't depend on it.
  - `matched` is reported by the player's device, so a script can inflate match counts in the team view. Made-up device
    ids are unlimited until a Cloudflare rate-limit rule or Turnstile is set up (API.md, "Limits and abuse").
  - Raw swipes dated exactly 30 days ago are kept one more day; a failed cleanup isn't retried until the next day.
  - Page text that disagrees with a row, left for the owner: Alante's page says 15 affordable homes (cell empty);
    Columbia & A's 15 affordable homes are off-site; Poway Paseo's "335-stall" lot may be all of its parking.
  - Chat rounds can't yet ask for coastal, bayfront or historic buildings: `ChatNeed` has no field for them.
- T116–T130 are queued from a fresh-eyes review of every screen at phone sizes. Its three main findings: an approval
  that doesn't match shows nothing to a sighted player; real bios (185–245 characters) and names (up to 50) are much
  longer than the samples the checks use, so the card cuts them; and a shared building link doesn't lead to that
  building in the deck. Its questions for the owner are under "Waiting on the owner" in TASKS.md.
