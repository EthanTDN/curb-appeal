# Tasks

- [x] T001: Scaffold a Vite + React + TypeScript app with Vitest, mobile-first layout
  Done when: `npm test` and `npm run build` pass, the app shows a full-screen placeholder card at 390x844, and AGENTS.md "Checks" lists the commands.
- [x] T002: Define the Building data format and a validator
  Done when: src/data/schema.ts describes a building (id, name, neighborhood, address, stats, status, architect, photos with credit, BuildSD article URL, bio, prompts, rarity), and a test checks that every entry in src/data/buildings.json is valid.
- [x] T003: Add 10 placeholder buildings with clearly fake details
  Done when: buildings.json has 10 entries that pass validation, every field reads PLACEHOLDER or uses an obviously fake value, and photos are local placeholder images.
- [x] T004: Building profile card component
  Done when: the card shows a photo carousel, name, neighborhood, key stats and bio, tapping it opens the full profile with prompts and the article link, and a component test renders a building.
- [x] T005: Swipe gestures (drag left/right, plus buttons) with a stack of upcoming cards
  Done when: swiping works by touch and mouse, the buttons do the same thing, and a test checks that the stack advances and records each decision.
- [x] T006: Game logic module: daily swipe limit, match chance by rarity, collection
  Done when: src/game/ has pure functions with tests covering the limit resetting at local midnight, seeded match chance, never showing a building twice in a day, and adding matches to the collection.
- [x] T007: Save progress on the device (localStorage) behind a small storage interface
  Done when: a reload keeps today's swipes and the collection, and tests use an in-memory fake.
- [x] T008: Match celebration screen and Collection page
  Done when: a match shows a "It's a match!" screen, and the Collection page lists matches grouped by rarity, with an empty state.
- [x] T009: "Out of swipes" screen with a countdown to tomorrow
  Done when: at the limit the deck is replaced by the countdown, and a test covers it.
- [x] T010: Write CONTENT-GUIDE.md for building bios and prompts
  Done when: the guide covers voice, humor rules (affectionate, nothing mean about real people or businesses), length limits, 10 example prompts, and how to credit photos.
- [x] T011: Script to check and preview building data: `npm run check-data`
  Done when: the script validates src/data/buildings.json, prints each problem with the building id, exits non-zero on errors, and AGENTS.md "Checks" includes it.
- [x] T012: Write IMPORTING.md: how a human adds a real BuildSD building
  Done when: it walks through finding the facts in a BuildSD article, filling every field, adding a credited photo, and running the checks, with a filled-in example that is clearly marked as an example.
- [ ] T013: Swipe-feel polish: haptic tap on decision, card springs back smoothly, next card scales up as the top one leaves
  Done when: a vibration (where supported) fires on approve/deny, the behaviours work on a phone-sized viewport, and reduced-motion users get no animation (test the reduced-motion path).
- [ ] T014: Photo carousel on the full profile when a building has several photos
  Done when: tapping the left/right half of the photo moves between photos, dots show position, and a component test covers 1 and 3 photos.
- [ ] T015: Make it an installable PWA with offline support
  Done when: a service worker caches the app shell, the app loads offline after the first visit, and the manifest passes Lighthouse's installability check (note the result in LOG.md).
- [ ] T016: Share card: "I matched with ___" image for Discord
  Done when: the match screen has a Share button that uses the Web Share API with a generated PNG of the card (fallback: download the image), and the image generation is unit tested.
- [ ] T017: Deploy setup for Cloudflare Pages
  Done when: DEPLOY.md explains connecting the GitHub repo to Cloudflare Pages (build command, output folder), and `npm run build` output works when served from a subfolder.
- [ ] T018: Design a swipe-tally API (Cloudflare Worker + D1), written up first, no code
  Done when: API.md describes endpoints, the anonymous data stored (no personal data), rate limiting, and how leaderboards are computed, ready for a human to approve.
