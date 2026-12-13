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
- [x] T013: Swipe-feel polish: haptic tap on decision, card springs back smoothly, next card scales up as the top one leaves
  Done when: a vibration (where supported) fires on approve/deny, the behaviours work on a phone-sized viewport, and reduced-motion users get no animation (test the reduced-motion path).
- [x] T014: Photo carousel on the full profile when a building has several photos
  Done when: tapping the left/right half of the photo moves between photos, dots show position, and a component test covers 1 and 3 photos.
- [x] T015: Make it an installable PWA with offline support
  Done when: a service worker caches the app shell, the app loads offline after the first visit, and the manifest passes Lighthouse's installability check (note the result in LOG.md).
- [x] T016: Share card: "I matched with ___" image for Discord
  Done when: the match screen has a Share button that uses the Web Share API with a generated PNG of the card (fallback: download the image), and the image generation is unit tested.
- [x] T017: Deploy setup for Cloudflare Pages
  Done when: DEPLOY.md explains connecting the GitHub repo to Cloudflare Pages (build command, output folder), and `npm run build` output works when served from a subfolder.
- [x] T018: Design a swipe-tally API (Cloudflare Worker + D1), written up first, no code
  Done when: API.md describes endpoints, the anonymous data stored (no personal data), rate limiting, and how leaderboards are computed, ready for a human to approve.
- [x] T019: First-visit intro: three short screens explaining swiping, matches and the daily limit
  Done when: it shows once on the first visit (remembered in storage), can be skipped, and a component test covers showing, skipping and not showing again.
- [x] T020: Automated accessibility checks for the main screens
  Done when: tests run axe (via vitest-axe or @axe-core/react; note the dependency in LOG.md) on the deck, full profile, match screen and portfolio, and report no violations.
- [x] T021: Portfolio stats and filters
  Done when: the portfolio shows totals by rarity and land use, can filter by neighborhood, and the filtering is a tested pure function.
- [x] T022: Daily streak
  Done when: swiping on consecutive days increases a streak shown in the top bar, missing a day resets it, and the rules are pure functions with tests (including across midnight and a skipped day).
- [x] T023: Sign in with a BuildSD account (Firebase Auth, email and password)
  Done when: a sign-in sheet on the Portfolio page signs in, signs out and sends password resets through an AuthService interface, Firebase loads only on demand, sign-in is hidden without the VITE_FIREBASE_* settings, new players are linked to buildsd.org to sign up, and tests cover each path with a fake AuthService. ACCOUNTS.md explains the setup.
- [x] T024: Progress merge rules for syncing between devices
  Done when: a pure function in src/game/ merges two saved progress states as described under "Signed-in players" in API.md (portfolio union keeping the earliest match date, today's swipes union capped at the daily limit, older days dropped), with tests including the same building matched on two devices and two devices that together swiped more than the limit.
- [x] T025: Firebase ID token verification for the future API Worker
  Done when: a standalone module (e.g. worker/verifyIdToken.ts) checks a token's RS256 signature against a supplied key set, plus issuer, audience, expiry, issued-at and subject, as listed in API.md; tests use a locally generated key pair and never hit the network; any new dependency (such as jose) is noted in LOG.md. Do not build the rest of the Worker until a human approves API.md.
- [x] T026: Announce swipe results to screen readers
  Done when: after each approve/deny a polite live region says what happened and what's next (e.g. "Denied Lorem Lofts. Next: Ipsum Commons, Hillcrest"), matches and the two end-of-day states (out of approvals, seen today's buildings) are announced too, and a component test checks the messages.
- [x] T027: "Second thoughts": undo the last swipe, once a day
  Done when: an Undo button next to Approve/Deny brings back the last card if it was denied (approvals can't be undone, so nobody can re-roll matches), it can be used once per local day, the rule is a pure function in src/game/ with tests (including that an approval can't be undone and the allowance resets at midnight), and the building goes back on top of the deck without counting toward the day's 40 buildings shown (it was denied, so no approval is refunded).
- [x] T028: Font loading and performance budget
  Done when: only the font files the page needs load on first paint (check the Network panel or Playwright's request list; note before/after sizes in LOG.md), the main fonts are preloaded or use font-display swap, and a test or script fails the build if the main JS bundle grows past 100 KB gzipped.
- [x] T029: Building of the day
  Done when: one building per day (picked with a seeded random from the date, the same for every player) is shown first in the deck with a "Building of the day" badge, it's skipped if already matched, and the pick is a tested pure function.
- [x] T030: Player profile: data format and rules
  Done when: src/game/profile.ts defines a player profile (optional display name, at most 24 characters; an avatar id; answers to 3 prompts picked from preset lists in src/data/profilePrompts.ts, e.g. "My ideal neighborhood...", "Dealbreaker...", "My love language..."; and "looking for" picks: building types, height as low-rise 1-4 / mid-rise 5-11 / high-rise 12+ stories, status, and extras such as "lots of homes", "affordable homes", "little or no parking"), a validator, save and load on the device behind the KeyValue storage (key curb-appeal:profile), and tests. No free text except the name. Not in this version: "near transit", which needs a new field in the building data.
- [x] T031: Profile editor page
  Done when: a "You" page, reachable from the top bar, lets players create and edit their profile: name, one of at least 8 drawn SVG avatars (no photo uploads), prompt answers and "looking for" picks. It saves on the device. The portfolio invites players without a profile to make one. Component tests and an axe check cover it; checked at 320 and 390px wide.
- [x] T032: Buildings that are your type are more likely to approve you back
  Done when: a pure function scores how well a building fits the player's "looking for" (0 to 1), and the match chance goes up by at most 25% at a perfect fit (common 60% to 75%); buildings that don't fit are never less likely than without a profile, and no profile means today's odds. Tests cover each preference, the cap and no profile. The full profile sheet says "You're their type" when the fit is high, and the intro's odds screen mentions the bonus.
- [x] T033: Buildings react to your profile when you match
  Done when: the match screen can add one line about the player's profile ("Jacaranda Flats liked your answer about bike lanes"), picked by a pure function from pre-written lines in src/data/reactions.ts, keyed by prompt answers and "looking for" picks and following CONTENT-GUIDE.md; there's no line without a profile; the same building and profile always give the same line; tests cover it.
- [x] T034: Share your profile as an image
  Done when: the You page has a Share button that makes a profile card image (avatar, name, prompt answers, what they're looking for) using the same share code as matches (Web Share API, download fallback), with the layout unit tested like the match card.
- [x] T035: Daily limit on approvals instead of swipes
  Done when: players get 10 approvals a day and denying is free, at most 40 buildings are shown a day, the day ends when either runs out (unused approvals don't carry over), buildings a player hasn't seen come before ones they denied, old saved progress still loads, the top bar, deck, end-of-day screens and intro say so, the sync merge and API.md use the new caps, and all of it is tested.
- [x] T036: Ship the building list as its own file
  Done when: buildings.json is no longer baked into the main script: the build gives it its own hashed file, index.html preloads it, the app fetches it at start with a loading state and a retry if it fails, it is in the offline cache after the first visit, and tests cover the loader.
- [x] T037: Permanent building ids
  Done when: src/data/building-ids.json lists every id that has ever shipped as active or retired, `npm run check-data` fails on an unregistered, renamed, deleted or reused id (`-- --register` adds new ones), the rules are a tested pure function, the app ignores saved matches with retired buildings, and IMPORTING.md explains adding and removing buildings.
- [x] T038: Real-browser checks in the repo
  Done when: `npm run e2e` runs Playwright against the production build and checks that no screen scrolls sideways at phone widths (including every width from 320 to 430px for the top bar), an axe accessibility run with colour contrast on every main screen, a play-through that survives a reload, and that the game loads offline after the first visit.
- [x] T039: Run the checks on every pull request
  Done when: a GitHub Actions workflow runs check-data, the unit tests, the build and the browser checks on every pull request and on main, and AGENTS.md says the pull request must be green.
- [x] T040: Clear out old cached files after an update
  Done when: after the service worker caches a new version of the page, it deletes cached files under assets/ that the new page no longer refers to (each deploy currently leaves the old script and building list in the phone's cache), a browser check covers it, and offline still works.
- [x] T041: API foundation and POST /api/swipes
  Done when: a Cloudflare Pages Function at /api/swipes stores anonymous swipes in D1 as API.md describes (player ids stored only as keyed hashes, unknown buildings and out-of-range days dropped, the game's daily limits enforced inside the insert, repeats ignored), per-building daily totals are kept in step in the same transaction, raw swipes older than 30 days are deleted, the tables create themselves, nothing is stored without a database and a real secret, and tests run it against a real local D1.
- [x] T042: GET /api/leaderboard
  Done when: the endpoint returns the most-approved buildings, neighborhoods and building types for this or last week or month (San Diego dates) or all time, ranked by the smoothed score in API.md, leaving out anything with fewer than 20 swipes, returning only the top of each list and no denial counts, cached in D1 so a busy board costs one row read, with tests.
- [x] T043: The app sends swipes to the API
  Done when: the app makes a random device id, queues each swipe on the device, sends the queue in batches (after a few swipes, when the app is hidden, and at launch), retries later after a failure, gives up quietly where there is no API, and the queue rules are tested pure functions.
- [x] T044: Leaderboards page
  Done when: a Leaderboards page shows Week / Month / All time tabs with the top buildings, neighborhoods and building types from the API, with loading, empty and failed states, the entry point only appears where the API answers, and the page has component tests and entries in e2e/screens.ts.
- [x] T045: Team stats for the BuildSD team
  Done when: GET /api/team-stats returns approvals, denials and match rates per building and per day, only to signed-in BuildSD accounts listed in the Worker's settings (everyone else gets a 404, and with no list the endpoint is off), with tests, and the app shows a simple team view to those accounts.
- [x] T046: Signed-in players: account swipes and progress sync
  Done when: a valid BuildSD sign-in token makes swipes count per account instead of per device, GET/PUT/DELETE /api/progress store, merge (with mergeProgress) and delete a signed-in player's progress, the app syncs when signed in and on sign-in, and all of it is tested with made-up tokens.
- [x] T047: Public boards are never the whole ranking
  Done when: the public leaderboard lists a building or neighborhood only if it is approved at least as often as the site-wide average (and at least once), so with few buildings the bottom of the board can't be read as a 'most denied' list, the page says so, and tests cover it.
- [x] T048: Docs for the API as built
  Done when: API.md describes the routes, storage, limits and decisions as built (not as first proposed), DEPLOY.md has the steps to set up the database, the secret, the team list and the curb-appeal.buildsd.org address, ACCOUNTS.md says what signing in now does, and the roadmap is up to date.
- [x] T049: A link that opens a building
  Done when: opening the site with ?b=<building id> shows that building's full profile over the deck (unknown or retired ids are ignored), the match share text and the leaderboards' building rows use such links, the address is cleaned up when the profile closes, and tests cover the parsing as a pure function plus one browser check.
- [x] T050: Share the week's top building as an image
  Done when: the leaderboards page has a Share button that makes a "This week's most approved" image (the top building's art, name, neighborhood and approvals, and the dates) with the same share code as matches, shown only when the board has a top building, with the layout unit tested like the match card. It must not show denials or any building other than the top one.
- [x] T051: Save the dating profile to the account (all but its name)
  Done when: a signed-in player's profile (src/game/profile.ts) is saved with their progress and arrives on their other devices, the newer edit wins (add an updated time to the profile), the API checks it with the same validator the app uses and stores nothing else, resetting progress leaves it alone, and tests cover the merge rule, the route and the app.
- [x] T052: BuildSD's colours and typefaces
  Done when: the game uses buildsd.org's palette (cream paper, black ink, BuildSD green for approve and primary buttons, its gold, orange, red and teal for the land-use colours) and its typefaces (Orelega One for display, Barlow for text), the values live in one place (src/theme.ts, mirrored as CSS variables, with a test that the two agree), the share images, app icon and browser colours match, and the accessibility checks still pass.
- [x] T053: Sounds for swipes, taps and matches
  Done when: approving and denying play a rubber-stamp sound (rising for approve, falling for deny), a match plays a short fanfare, buttons tick, saving and sharing chime, the end of the day and errors have their own sounds, all synthesised with the Web Audio API from data in src/sound/sounds.ts (no audio files), a "Sound effects" switch on the profile page turns them off and is remembered, nothing touches the audio system while sound is off or before the first tap, and tests cover the player with a fake audio system plus a browser check that renders the real audio and measures it.
- [x] T054: A tab bar for getting around, and a You page for settings
  Done when: a bar at the bottom of every page has a tab for Swipe, Portfolio (with the number of matches), Leaderboards (only where the API exists) and You, the tab being shown is marked for screen readers (aria-current), the top bar is just the name and the day's status, the You page holds the dating profile (an invitation until one is made, and the editor on its own while editing), BuildSD sign-in, team stats for team accounts, the sound switch, a way to see the intro again, and resetting progress, the portfolio page keeps only the collection, one invitation to make a profile and a line saying where it is saved, the whole deck fits without scrolling on a 390x664, 360x640 and 375x553 screen, and e2e/screens.ts covers the You page in each state.
- [x] T055: Motion that answers the player
  Done when: a match is one orchestrated moment (the stamp lands, the title pops, the building's note arrives, paper confetti in the land-use colours falls, more of it for rarer finds), pages settle in when a tab opens and sheets dim the page behind them, the approvals counter, the streak's flame and the portfolio badge move only when they change, the intro's pictures arrive with a little motion, a player who has never swiped sees the top card lean each way once with its stamps and can still swipe at any moment, and none of it runs for a player who asked for reduced motion (checked in a real browser).
- [x] T056: Load the share-image code and the team page on demand
  Done when: the code that draws share images (src/share/shareCard.ts, profileCard.ts) and the team stats page are not in the main script, each loads the first time it is needed, sharing still works offline after the first visit, and `npm run build` reports the smaller main script.
- [x] T057: End-of-day screens that sum up the day
  Done when: the screens shown when today's swiping is over (out of approvals, seen today's buildings, seen every building) show today's approvals, denials and matches, pictures of up to five buildings matched today that open their profiles (the rest counted as "+N"), and the streak with what tomorrow makes it, the figures come from a tested rule in src/game/game.ts and start again at midnight, and e2e/screens.ts covers a day with matches and a long streak.
- [x] T058: A link preview for Discord
  Done when: the built page carries Open Graph and Twitter-card tags (title, description, a full-address picture and page address taken from `VITE_SITE_URL`, which defaults to https://curb-appeal.buildsd.org), public/og.png is a 1200x630 picture in the game's look drawn by `npm run og`, a browser check confirms the tags and that the picture is served at that size, and DEPLOY.md explains the setting and how to redraw the picture.
- [x] T059: Arrow-key hints for players on a computer
  Done when: in a wide window with a mouse, the Deny and Approve buttons each show the arrow key that does the same thing, phones and touch tablets never see the hints, the hints are not part of the buttons' accessible names, and a browser check covers both sizes and that the key works.
- [x] T060: Play inside a sandboxed frame
  Done when: the game starts and plays in a frame that refuses storage, service workers and address changes (embedded previews work like this) with no uncaught error, there is a unit test for the service-worker registration, and a real-browser check plays a few swipes inside such a frame.
- [x] T061: Room in the main script, and two phone fixes
  Done when: the pages behind the Portfolio, Leaderboards and You tabs load on demand and are fetched as soon as the deck is up (so a tab still opens at once, and they work offline), a page whose code can't be fetched says so and offers to try again instead of taking the app down, the main script is at least 4 kB (gzipped) under where it was, tapping Deny or Approve twice quickly can't zoom the page on a phone, and all of it is covered by tests.
- [x] T062: A portfolio grid without gaps
  Done when: the portfolio shows its matches as one grid, rarest first and the newest match first within a rarity (a tested rule in src/game/portfolio.ts), every tile carries its rarity, a small portfolio no longer leaves half-empty rows, and on a 320px phone the title and the count each stay on one line.
- [x] T063: Tests that don't depend on the real building list
  Done when: every unit test and browser check uses a fixed list of made-up buildings (src/test/buildings.json) instead of src/data/buildings.json, the browser checks' build ships that list through one documented switch (FIXTURE_BUILDINGS) that a real deploy never sets, a test confirms every building in it is marked as a sample, and the whole suite passes with a different real list and the samples retired.
- [x] T064: Import buildings from a spreadsheet
  Done when: `npm run import-buildings -- sheet.csv` reads a CSV exported from Google Sheets or Excel and reports, by row number, what it would add or update and every problem, `--write` adds the rows to buildings.json and registers their ids only when every checked row is valid, a row is left out until a person fills in its `checked` column, no fact is ever filled in or rounded by the import, ids stay permanent across renames, `--retire-samples` takes the sample buildings out, a template (buildings-template.csv) and IMPORTING.md explain the columns, the architect is optional, and the rules are unit tested.
- [x] T065: Photos wherever a building's picture shows, with a fallback
  Done when: a building with a photo shows it on its deck card, portfolio tile, match screen, end-of-day thumbnails and the leaderboard's top row (not only the card and full profile), a photo that can't be loaded gives way to the next photo or to the drawn illustration instead of a broken picture, share images still draw from the illustration, and unit tests plus browser checks with made-up photos (one of them missing) cover it, including four screens in e2e/screens.ts.
- [x] T066: The portfolio at 200 buildings
  Done when: the game has been played with a list of 200 buildings and a portfolio of 60 (deck, a swipe, the portfolio at 320 and 390px, with no error and no sideways scroll), two tiles in a row are the same height however long their names are, and the all-time totals are written with thousands separators.
- [x] T067: A keyboard shortcut for Undo on a computer
  Done when: pressing Z (or Ctrl+Z, or Cmd+Z) does what the Undo button does, on the deck and on the end-of-day screens, with the same sound; it does nothing while a dialog is open, while a card is still flying away, or when no undo is on offer; the Undo button shows a Z keycap only where the arrow keycaps show; tests cover the key and a browser check presses it.
- [x] T068: Offer to install the game (Add to Home Screen)
  Done when: where the browser offers an install prompt (Chrome and Edge), the You page has an Install button that opens it and says "Installed" afterwards; on an iPhone or iPad the You page gives the Safari steps instead; nothing is offered when the game already runs from the home screen, inside a frame, or where it can't be installed; the end-of-day screens carry one line suggesting it, which the player can hide for good; tests cover the rules and both screens, and the screens are in e2e/screens.ts.
- [x] T069: Tell players what is kept about them
  Done when: the foot of the You page says in plain words that swipes are counted for the leaderboards with nothing that identifies the player (only in a build that reports swipes), and that the portfolio and dating profile stay on the device unless the player signs in; it doesn't repeat or contradict the account section for a signed-in player; tests cover each case.
- [x] T070: A crash screen instead of a blank page
  Done when: an error thrown while any screen is being drawn shows "Something broke" with a "Reload the game" button and the line that progress is saved, instead of an empty page; a unit test covers it and the screen is in e2e/screens.ts.
- [x] T071: A phone held sideways, and tablets
  Done when: the main screens have been looked at on a phone on its side (844×390, 667×375) and on a tablet both ways (768×1024, 1024×768); a phone on its side, where the card is cut off and the buttons fall off the screen, is asked to turn upright and finds the game as it was when it does; tablets and short computer windows keep the game; browser checks cover both.
- [x] T072: Say so when a match is the building of the day
  Done when: matching with today's building of the day shows "Building of the day" on the match screen and on the "It's a match" share image, and the share text starts "I matched with today's building of the day"; a match with any other building is unchanged; the rule is in src/game or src/share with tests, and a match screen in e2e/screens.ts shows it.
- [x] T073: Streak milestones
  Done when: on the day a streak reaches 7, 30, 100 or 365 days, the end-of-day streak line says so (for example "7 days in a row. A full week.") and the 'success' sound plays once when that screen first shows; on every other day the line reads as it does now; which days are milestones and the line for each is a tested function in src/game; nothing new is saved.
- [x] T074: Mark today's matches in the portfolio
  Done when: the tile of a building matched today wears a "New" tag (top left, opposite the rarity tag) until the day rolls over, and the order stays rarest first; the rule is a tested function with a fixed clock, and a portfolio screen in e2e/screens.ts shows one.
- [x] T075: Find a neighborhood among many
  Done when: with more than 8 neighborhoods in the portfolio's filter, the row shows "All", the 7 with the most matches, and a "More" chip that opens the full list (alphabetical, with counts) in a sheet built on src/components/Dialog.tsx; picking one there filters the grid and the stats exactly as a chip does and the row then shows it as chosen; with 8 or fewer the row is as it is now; tests with 30 neighborhoods, and the sheet is in e2e/screens.ts.
- [x] T076: Show the player's own matches on the leaderboards
  Done when: on the Leaderboards page a building in the player's portfolio wears a small "In your portfolio" mark (words for screen readers, not colour alone); it is worked out on the device from saved progress and nothing more is sent to the API; tests cover a matched and an unmatched row, and the leaderboards screen in e2e/screens.ts shows one.
- [x] T077: Open the full profile from the keyboard
  Done when: on a computer the Up arrow opens the top card's full profile (Escape already closes it), the "Full profile" button shows an ↑ keycap wherever Deny and Approve show theirs, and the key does nothing while a dialog is open or a card is flying away; unit tests, and one more step in the 'on a computer' browser check.
- [x] T078: A first screen before the game's code arrives
  Done when: index.html itself draws the top bar's "Curb Appeal" and a "Loading…" line in the game's colours, so a slow connection shows the game's name instead of an empty page; it looks the same as the loading screen that follows it (no jump when the game takes over); with scripts switched off it says the game needs JavaScript; a browser check holds the script back and sees it, and another runs with JavaScript off.
- [x] T079: The phone's Back button closes what is open
  Done when: with a building's profile, the match screen, the sign-in sheet, the intro or the neighborhood list open, the phone's or browser's Back button closes it and the game stays on screen; from Portfolio, Leaderboards or You, Back returns to Swipe; closing one of them another way (its own button, Escape, the backdrop) leaves no extra step in the history, so Back never needs two presses; a link to a building (?b=) still opens its profile and Back closes it; the rule lives in one tested hook, and a browser check plays it through with page.goBack().
- [x] T080: Link previews that name the building
  Done when: the link the game's Share buttons post for a building previews with that building's name and the start of its bio where chat apps read them (og:title, og:description, og:url, twitter:title, twitter:description), and with its first photo when it has one at a full web address; the link opens the game with that building's profile showing; an unknown id opens the game's front page; the game's own page is still served as a plain file, with no Function in front of it; names and bios are escaped; the page is a pure tested function behind a Pages Function; DEPLOY.md says how to try it, and it has been fetched from Cloudflare's local runtime.
- [x] T081: Tell a friend about the game
  Done when: the You page has a "Share Curb Appeal" row that opens the phone's share sheet with a line about the game and its address (no building, nothing about the player), and copies the address where there is no share sheet, saying "Link copied"; it is tested with a fake share sheet and a fake clipboard, and the You page screens in e2e/screens.ts show it.
- [x] T082: Windows high-contrast mode
  Done when: every screen in e2e/screens.ts has been looked at with forced colours on (Playwright's forcedColors: 'active'); anything that vanished is fixed (stamp outlines, the chosen tab, pressed chips, keyboard focus, the land-use edge of a card) with real borders or the system colours; a browser check keeps the chosen tab and a pressed chip telling apart from the rest in that mode.
- [x] T083: Leave Back alone when the game is shown inside another page
  Done when: inside a frame (a preview, an embed) the game adds nothing to the history and never steps it back, because Back there belongs to the page around it; sheets and pages still close with their own buttons and Escape; on a page of its own Back works as in T079; the rule is tested with a fake window that is framed, not framed, and not allowed to look.
- [x] T084: Nothing can be dragged sideways while the game animates
  Done when: a browser check plays the game with animations on (every other check turns them off) through the intro, a match, a profile, a denied card, a change of page and the end of the day, watching every frame for a scrolling area or page wider than itself; what it finds is fixed (the match sheet and the intro both widened for a moment); AGENTS.md says new animations get a step in that check.
- [x] T085: A quick flick swipes the card
  Done when: letting go of a card decides it when it is past the distance it needs today, or when it was flicked quickly that way from closer in (at least 36px, moving 0.5px per ms or faster, more sideways than down); flicking a card back toward the middle from past that distance cancels; a drag the phone takes over is never a flick; the rule and the speed measurement are tested pure functions in src/components/swipeFeel.ts, and a browser check flicks a card each way and lets a slow short drag spring back.
- [x] T086: The game holds up with the text size turned up
  Done when: with the browser's text size at 125%, 150% and 200%, no screen in e2e/screens.ts has anything cut off or wider than a phone (320 to 430px); the bars, buttons and stamps grow with the setting only as far as they still fit, and everything meant for reading (bios, prompts, explanations) grows all the way; a browser check runs every screen at those sizes; `npm run shots` can take its pictures at a text size (SHOTS_TEXT), and the screens have been looked at at 150%.
- [x] T087: The tab's title follows the page, and a robots.txt
  Done when: the browser tab's title names the open building's profile, else the page (Your portfolio, Leaderboards, You, Team stats), then "Curb Appeal", and is just "Curb Appeal" while swiping, so the browser's history and tab list say where each entry goes; the rule is a tested function and the app sets it; the site serves a real robots.txt (a Lighthouse audit found the game's page being served in its place) that allows the site and keeps crawlers out of /api/.
- [x] T088: A matched building's profile says when you matched
  Done when: under the name, a matched building's profile reads "<neighborhood>, matched today", "matched yesterday", "matched Dec 3", or "matched Dec 3, 2025" for another year, by the player's own calendar days; an unreadable saved date falls back to "in your portfolio"; the wording is a tested function in src/game/portfolio.ts and an app test opens a profile from the portfolio.
- [x] T089: Room for a thumb on everything tappable
  Done when: on every screen in e2e/screens.ts, each button, link, chip and switch answers a touch 19px either side of its middle, across and down (a 38px target or better; links inside a sentence excepted), checked by touching those points in a real browser, not by measuring the drawn size; controls that are drawn smaller (the game's name in the top bar, filter and answer chips, text buttons, Undo, the install tip's close) keep their look and get an invisible margin that takes the touch.
- [x] T090: Screens narrower than any phone
  Done when: every screen in e2e/screens.ts fits at 280px and 260px wide (a folded phone's cover screen; an iPhone with Safari's page zoom turned up, which narrows the page instead of enlarging the text), with nothing cut off; the layout check's list of widths includes them.
- [x] T091: ARCHITECTURE.md, a map of what is built
  Done when: the repo has an ARCHITECTURE.md with a diagram GitHub draws (Mermaid) of the game, the API, the database, hosting and sign-in as they are now, a table of what lives in each folder under src/, the API's routes in a line each, what the checks cover, and what is not built yet; README.md links to it; every claim in it has been checked against the code.
- [x] T092: Your numbers on the You page
  Done when: the You page has a "Your numbers" section with approvals given, denials, matches, the longest streak, and how often buildings approve the player back (once there are enough approvals to mean something; days played isn't kept, so it is left out); the longest streak is saved with the progress (older saves start from the current streak), survives the merge of two devices (the larger wins) and the account sync, and API.md's description of the saved progress is updated; the numbers come from one tested function in src/game; the You page screens in e2e/screens.ts show it.
- [x] T093: The illustration stands in for a slow photo
  Done when: where a building has a photo that has not arrived after a quarter of a second, its drawn illustration shows in the photo's place until it does, so a slow connection never shows an empty coloured box; a photo that arrives sooner never shows the illustration first (nothing flickers on a normal connection); a photo that fails leaves the illustration, as before; photos in long lists, which wait until they are near the screen, are not timed; unit tests with a slow, a quick, a failed and a list photo, and a browser check that holds a photo back.
- [x] T094: More headroom in the main script
  Done when: `npm run build` reports the main script at 90 kB gzipped or less (it is at about 96 of a 100 kB budget) by loading on demand what a first visit doesn't need before the first swipe (candidates: the match screen with its confetti and share code, the intro for players who have seen it, the account sheet); nothing visibly waits on a normal connection, the offline check still passes (the service worker keeps the new files), and LOG.md lists the before and after sizes.
- [x] T095: Share a streak milestone
  Done when: on the day a streak reaches 7, 30, 100 or 365 days, the end-of-day screen offers "Share" beside the milestone line; it makes an image in the style of the match image (the day count, the milestone's words, the game's name and address, nothing else about the player) and shares it the way the match image is shared; the image is drawn by a tested function like the other share images, and the milestone screen in e2e/screens.ts shows the button.
- [x] T096: Two rough edges from a second look at every screen
  Done when: the You page has no empty band between the profile's buttons and "Delete profile" (the share status takes no room until it has something to say, and is still announced), and the intro's third step has its own heading ("Denying is free") instead of repeating the "10 approvals a day" drawn above it, with the count still in its text for screen readers.
- [x] T097: A new player's first screen isn't held up by code it doesn't need yet
  Done when: Lighthouse (phone settings, a first visit) puts the largest paint back near where it was before T094 (2.3 s then; 2.6–2.8 s after T094 fetched the sheets' code the moment the deck appeared), by fetching that code a moment later and the intro's code at page start for a first visit; the main script stays at 90 kB gzipped or less, and a first match still never waits.
- [x] T098: A second try at downloading the game's code works in every browser
  Done when: after a failed download, Try again (a page) or opening it again (a sheet) fetches the file under a fresh address, so it loads even in browsers that remember the failure; sign-in, share images and the API code retry the same way; the offline cache answers the fresh address.
- [x] T099: Chat with your matches, in pre-written lines
  Done when: a match offers "Say hi", and a matched building's profile offers its chat; the building writes first, the player
  taps one of three replies each round, and the building types for a moment and answers (three rounds, then a sign-off);
  the lines come from `src/data/chatLines.ts`, picked per building so each one's chat stays the same, and lines about a
  trait show only when the building's data has it; replies picked are kept on the device and go with Reset progress;
  portfolio tiles show a new message until its chat is opened; unit tests, the chat screens in e2e/screens.ts, and a
  motion step pass.
- [x] T100: A first draft of the real buildings, from BuildSD's project pages
  Done when: `content/buildsd-buildings.csv` holds every BuildSD project page that is one building with a floor count
  (136), in the import spreadsheet's format: facts copied from each page's facts list, AI-drafted bios and two prompts
  that keep to CONTENT-GUIDE.md, a suggested rarity with the reason, and review notes on what to check; every
  `checked` cell is empty, so nothing goes into the game until a person checks it; the import tool's report accepts every
  row once checked; `content/buildsd-left-out.csv` lists the other pages and why; IMPORTING.md explains both.
- [x] T101: The New tag goes once the match has been looked at
  Done when: a building matched today stops wearing "New" in the portfolio once its full profile has been opened, from
  anywhere, and stays that way after a reload; a profile opened before the match doesn't count; midnight still clears every
  tag; the list of opened matches is kept on the device (curb-appeal:seen-today) and goes with Reset progress; unit tests
  cover the rule, the portfolio and the app.

- [x] T102: Week-long chats: three exchanges a day for seven days
  Done when: a match's chat runs seven days of three rounds, with a day heading for each and a goodnight after each day
  but the last, then a goodbye; the next day opens on the calendar day after the last one was finished (never more than
  one new day at a time, and a day started stays open past midnight); a day's first message counts as unread, shown on
  the portfolio tile and as a dot on the Portfolio tab; chats saved in the old one-day format carry over; every round has
  at least two versions that suit any building and the lines that mention a trait only go to buildings that have it;
  unit tests cover the rules, the lines and the screen, and the browser checks cover a later day and the whole week.

- [x] T103: Profile answers change the odds
  Done when: each profile answer has a taste (src/data/tastes.ts) saying which data-backed traits make a building love
  it or, rarely, wince at it; each loved answer makes a building 10% more likely to approve you back and each wince 10%
  less, on top of the "your type" bonus, never above 95%; the building's full profile says which of your answers it
  loves or winces at and whether you're more or less likely to match; a match reaction never praises an answer the
  building winces at; the intro and profile pages explain it; every answer is loved by some buildings and at most a
  quarter of answers can cause a wince; unit tests cover the traits, tastes, odds and screens, and a browser check
  covers the profile sheet.

- [x] T104: A first AI pass over the flagged rows of the BuildSD draft
  Done when: each of the 62 rows of `content/buildsd-buildings.csv` with review notes or no address has been read
  against its BuildSD page and the sources it links to; facts the sources settle are fixed, addresses filled in only where
  a source states one, unsupported claims taken out of bios and answers; each row's review notes start `AI pass:` and say
  what changed and what a person still has to decide; no `checked` cell or id is touched.

- [x] T105: Copy the owner's decisions on the BuildSD disagreements into the draft
  Done when: every decision in the shared "disagreements to reconcile" doc is in `content/buildsd-buildings.csv`, with
  bios and answers that quote a changed fact updated to match; a decision the game's columns can't hold is left for
  the owner and written in LOG.md; each changed row's review notes record the decision; no `checked` cell or id is touched.

- [x] T106: A healthcare land use
  Done when: `healthcare` is a land use like the other five: its own colour on cards, tiles, chats and leaderboards, a
  label, a chip in "Looking for", a trait that profile answers and chat rounds can use, a cross sign on its facade
  drawing, and the importer accepts it; the
  Barrio Logan clinic uses it; tests cover the trait and the import, and the leaderboard browser check shows a
  healthcare row.

- [x] T107: Gaylord Pacific counts as on the bay
  Done when: Gaylord Pacific's neighborhood in `content/buildsd-buildings.csv` is "Chula Vista Bayfront" (the name the
  game's bayfront list uses), its review notes record the owner's decision, and a test shows that name counts as
  bayfront while plain "Chula Vista" doesn't. SDSU Mission Valley: Senior Living is already common (T105).

- [x] T108: Browser checks on a port you choose
  Done when: `E2E_PORT=4174 npm run e2e` builds, serves and checks the game on port 4174 while another worktree uses the
  default 4173, and AGENTS.md says so.

- [x] T109: Check the docs against the code
  Done when: every claim in README, GOAL, ROADMAP, ARCHITECTURE, API, DEPLOY, ACCOUNTS, IMPORTING and CONTENT-GUIDE has been
  checked against the code and the stale ones are fixed.

- [x] T110: API hardening before the Discord launch
  Done when: the API refuses request bodies not sent as application/json, so another site can't post swipes through its
  visitors' browsers; a failed fetch of Google's sign-in keys no longer signs everyone out (the last good keys are used
  for up to an hour, and Google is retried at most once a minute); both are covered by worker tests.

- [x] T111: Public leaderboards don't send the score
  Done when: `GET /api/leaderboard` sends each board in ranked order with approvals only, so swipe and denial counts can't
  be worked out from approvals and scores; the game's reply check doesn't expect a score; API.md says so; a worker test
  checks that an entry carries only its name and approvals.

- [x] T112: Game rules review
  Done when: a streak survives the local date going back a day (but not a clock set far ahead), a saved game with damaged
  parts starts fresh instead of crashing, today's deck never offers a card that can't be swiped after undoing a building
  that was since retired, and a seeded test covers the rules for merging two devices' progress.

- [x] T113: More profile answers get their own match reaction line
  Done when: at least 30 of the 36 profile answers have their own reaction line, there are at least 3 generic templates,
  and `src/data/reactions.test.ts` checks every line's placeholders, length, keys and uniqueness.

- [x] T114: More chat lines for variety
  Done when: every round of days 2–7 has at least 5 versions that suit any building, traits that had no versions (low,
  mid, park, healthcare, civic, commercial, mixed-use, residential) have some, and `src/data/chatLines.test.ts` checks
  shape, lengths, variety, real traits and these minimums.

- [x] T115: Parking counts and address leads in the BuildSD draft
  Done when: every row of `content/buildsd-buildings.csv` whose BuildSD page states a whole-project parking count has it,
  with the quoted phrase in its review notes, and each of the 8 rows without an address has a suggestion for the owner
  to confirm (or a note that none was found); no `checked` cell or id is touched.

- [ ] T116: Show a visible result when an approval doesn't match
  Done when: after an approval with no match, the line under the card (`.deck-line`) shows a short in-voice message that
  fits on one line at 320px whatever the building's name (for example "No match this time. Rare ones play hard to get.").
  It replaces "Building N of M today" until the next swipe or about 4 seconds, whichever comes first; the card does not
  move; denials and matches don't show it; it still shows with reduced motion. A new screen in `e2e/screens.ts` ("deck,
  right after an approval that didn't match") passes the layout and accessibility checks, and a test in
  `e2e/play.spec.ts` checks the message appears and is gone after the next swipe.
  Why: "it has to approve you back" is the game's central moment, and today only screen readers are told about a "no".
  Files: `src/components/Deck.tsx`, `src/App.tsx`, `src/styles.css`.

- [ ] T117: Test buildings as long as the real ones
  Done when: `src/test/buildings.json` includes a building whose name is 50 characters (the longest in the BuildSD draft)
  and one whose bio is 245 characters (the longest draft bio); a screen in `e2e/screens.ts` puts the long one on top of
  the deck so the existing layout checks run against it; `npm test` and `npm run e2e` pass.
  Why: the sample names are 11–23 characters and the bios 100–156, so no check sees what real content does to the card.
  Do this before T118.

- [ ] T118: The card fits a real-length bio and name
  Done when: at 390x844 and 360x740 the whole 245-character test bio shows on the top card with no "…" (for example by
  letting the picture give up height); at 375x667 and 320x568, where it can't all fit, the cut ends at a word boundary
  followed by a visible "more" cue that opens the full profile; a 50-character name takes at most two lines and the
  picture stays at least 120px tall at 320x568; browser checks in `e2e/layout.spec.ts` cover all four sizes.
  Depends on T117. Files: `src/components/ProfileCard.tsx`, `src/styles.css` (the `.bio` line clamps).

- [ ] T119: Approve or deny from the full profile
  Done when: when the full profile sheet shows the deck's current top card, it has a footer that stays in view with Deny
  and Approve buttons styled like the deck's; pressing one closes the sheet and swipes the card with exactly the same
  result as the deck's buttons; the footer isn't shown for buildings opened from the portfolio, the leaderboards or the
  end-of-day thumbnails; with no approvals left only Deny shows; a component test and a test in `e2e/play.spec.ts`
  cover it. Files: `src/components/ProfileSheet.tsx`, `src/App.tsx`.

- [ ] T120: A shared building link puts that building on top of the deck
  Done when: opening `./?b=<id>` for a building that is neither matched nor seen today makes it the top card of today's
  deck, ahead of the building of the day, once the profile sheet and intro have closed, and it counts as one of today's
  buildings as usual; a link to a matched or already-seen building behaves as now; a unit test covers the deck order and
  a test in `e2e/play.spec.ts` covers the link. Files: `src/game/game.ts`, `src/App.tsx`, `src/share/link.ts`.

- [ ] T121: A day with no matches ends with something to do
  Done when: on the out-of-approvals and seen-everything screens, when today has 0 matches, a player with no dating
  profile sees a short line saying a profile helps buildings say yes, with "Make your dating profile" as the main button
  and "See your portfolio" as a text link; a player with a profile sees a consoling line instead; days with matches are
  unchanged; `src/components/EmptyStates.test.tsx` and a new screen in `e2e/screens.ts` cover it.

- [ ] T122: Sign-in errors show next to the button
  Done when: a failed sign-in shows its message between the password field and the Sign in button; the email and password
  fields get `aria-invalid="true"` and an `aria-describedby` pointing at the message; a browser test at 320x568 checks
  the error is inside the viewport after a failed sign-in. Files: `src/components/AccountSheet.tsx`, `src/styles.css`.

- [ ] T123: The portfolio's buildings show without scrolling on a small phone
  Done when: with 3 matches and no profile, at 375x667 and 320x568, at least 100px of the first row of building tiles is
  visible without scrolling (browser check in `e2e/layout.spec.ts`), for example by making the dating-profile nudge one
  compact line or moving it below the grid; the nudge's button says "Make your profile", as on the You page.

- [ ] T124: All of the match screen's buttons fit a 320x568 screen
  Done when: at 320x568 the match screen's "Keep swiping", "Say hi", "Share" and "See portfolio" are all fully visible
  without scrolling, with the profile line and with the "Building of the day" tag; a browser check in
  `e2e/layout.spec.ts` covers it; the screen at 390x844 looks as it does now.

- [ ] T125: A shorter intro
  Done when: each intro step's body is at most 2 sentences and 170 characters (unit test); step 3 keeps only the 10
  approvals, why to save them, and the midnight refill; the visible "Step N of 3" line goes (the dots stay, and screen
  readers are still told the step); at 320x568 every step's buttons are visible without scrolling.

- [ ] T126: The loading screen looks like the game
  Done when: while the building list loads, the screen shows a placeholder the size and position of the deck's card, in
  the card's colours, with "Loading buildings…" inside it and a quiet pulse that stops under reduced motion; the "building
  list failed to load" screen is laid out like the other error screens; `e2e/loading.spec.ts` checks the card appears
  within 8px of where the placeholder was.

- [ ] T127: The match screen shows you as well as the building
  Done when: a player with a dating profile sees their avatar in a circle overlapping the corner of the building's
  picture on the match screen, labelled "You" for screen readers; without a profile nothing changes; the "match, with a
  line about your profile" screen shows it and passes the layout and accessibility checks at 320 to 430px.

- [ ] T128: Finishing a week-long chat feels like an ending
  Done when: after the last exchange of day 7 the chat shows a closing card below the messages (the building's picture and
  a line in the game's voice), and from then on that building's portfolio tile shows a small "7 days" mark;
  `ChatSheet.test.tsx` and `Portfolio.test.tsx` cover it, and the "chat, the whole week" screen shows the card.

- [ ] T129: The profile editor's Save button is always in reach
  Done when: Save profile and Cancel sit in a bar that stays visible just above the tab bar while the form scrolls, at
  390x844 and 320x568, with enough bottom padding that the bar never covers the focused field; a browser check confirms
  Save is visible at the top of the form.

- [ ] T130: Several reaction lines per answer and trait
  Done when: each value in `src/data/reactions.ts` (answer lines, height, stage, extra and type lines) can hold several
  lines, `src/game/reaction.ts` picks one steadily per building and answer (the same building always says the same line),
  every slot that has more than one building saying it has at least 2 lines, and the tests cover the pick.

## Waiting on the owner (not for agents to start)

These need a decision or an account first. They have no checkbox so the runner skips them.

- Hosting at curb-appeal.buildsd.org with the API (DEPLOY.md), and BuildSD's Firebase settings (ACCOUNTS.md).
- The real buildings: check the rows of `content/buildsd-buildings.csv` against their articles (the 62 flagged rows
  have had an AI pass, T104, and the owner's decisions are in, T105), fill in the 8 missing addresses, then `npm run import-buildings` (IMPORTING.md, "The BuildSD draft").
- Where photos are hosted. Until then: share images that use a building's photo with its credit (the host must let the
  game read the pictures, which is a setting on the host).
- A Spanish version of the game's text.
- From the fresh-eyes review (Dec 2026), questions only the owner can settle:
  - Share in Discord only after the real buildings are in? With 10 samples and 10 approvals a day there is no scarcity.
  - Lower the leaderboards' 20-swipe minimum for the first month, or open on All time while Week is empty? With a small
    audience spread over ~130 buildings, the Week board may say "Not enough swipes yet" for days.
  - On a player's first match, should "Say hi" be the main button instead of "Keep swiping"?
  - Should sound start off?
