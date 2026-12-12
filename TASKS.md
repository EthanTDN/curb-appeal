# Tasks

- [ ] T001: Scaffold a Vite + React + TypeScript app with Vitest, mobile-first layout
  Done when: `npm test` and `npm run build` pass, the app shows a full-screen placeholder card at 390x844, and AGENTS.md "Checks" lists the commands.
- [ ] T002: Define the Building data format and a validator
  Done when: src/data/schema.ts describes a building (id, name, neighborhood, address, stats, status, architect, photos with credit, BuildSD article URL, bio, prompts, rarity), and a test checks that every entry in src/data/buildings.json is valid.
- [ ] T003: Add 10 placeholder buildings with clearly fake details
  Done when: buildings.json has 10 entries that pass validation, every field reads PLACEHOLDER or uses an obviously fake value, and photos are local placeholder images.
- [ ] T004: Building profile card component
  Done when: the card shows a photo carousel, name, neighborhood, key stats and bio, tapping it opens the full profile with prompts and the article link, and a component test renders a building.
- [ ] T005: Swipe gestures (drag left/right, plus buttons) with a stack of upcoming cards
  Done when: swiping works by touch and mouse, the buttons do the same thing, and a test checks that the stack advances and records each decision.
- [ ] T006: Game logic module: daily swipe limit, match chance by rarity, collection
  Done when: src/game/ has pure functions with tests covering the limit resetting at local midnight, seeded match chance, never showing a building twice in a day, and adding matches to the collection.
- [ ] T007: Save progress on the device (localStorage) behind a small storage interface
  Done when: a reload keeps today's swipes and the collection, and tests use an in-memory fake.
- [ ] T008: Match celebration screen and Collection page
  Done when: a match shows a "It's a match!" screen, and the Collection page lists matches grouped by rarity, with an empty state.
- [ ] T009: "Out of swipes" screen with a countdown to tomorrow
  Done when: at the limit the deck is replaced by the countdown, and a test covers it.
- [ ] T010: Write CONTENT-GUIDE.md for building bios and prompts
  Done when: the guide covers voice, humor rules (affectionate, nothing mean about real people or businesses), length limits, 10 example prompts, and how to credit photos.
