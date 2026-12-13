# Curb Appeal

A dating-app parody for San Diego buildings. Swipe right to approve, left to deny. If the
building approves you back, it's a match and goes into your portfolio. You get 10 approvals a day; denying is free, and
you can see up to 40 buildings a day.

Working title for "Building Tinder", a fun project for the BuildSD community. See GOAL.md.

```bash
npm install
npm run dev      # local dev server
npm test         # unit and component tests
npm run check-data  # validate building data
npm run import-buildings -- buildings.csv  # add buildings from a filled-in copy of buildings-template.csv (IMPORTING.md)
npm run build    # production build in dist/
npm run e2e      # real-browser checks (first: npx playwright install chromium)
npm run api      # after a build: the site and its API at localhost:8788, with a local database
npm run shots    # a picture of every screen, into shots/ (SHOTS=1280 for another width)
```

The look is BuildSD's: its colours and typefaces, in `src/theme.ts` and `src/styles.css`.
The sounds are synthesised in the browser from `src/sound/sounds.ts`; there are no audio files.

Project plan: GOAL.md (vision), ROADMAP.md (milestones), TASKS.md (next tasks), LOG.md (history).
Agents follow AGENTS.md.

Other docs: ARCHITECTURE.md (how the parts fit together, with a diagram), CONTENT-GUIDE.md (writing building profiles), IMPORTING.md (adding a real
building), DEPLOY.md (hosting on Cloudflare Pages, and setting up the API), API.md (leaderboards, team
stats and saved progress), ACCOUNTS.md
(signing in with a BuildSD account).
