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
