# Rules for AI agents

These apply to Claude, Codex and Gemini alike. Read GOAL.md first.

## Workflow
- Work only on the task you were given. Small, focused changes.
- Never push, never touch the main branch, never open PRs. The runner does that.
- Update TASKS.md (check off your task) and append to LOG.md before committing.
- If something is unclear, write it in LOG.md instead of guessing big.

## Checks (must pass before committing)
- `npm ci` (if dependencies changed)
- `npm run check-data` (validates src/data/buildings.json; building ids are permanent, see IMPORTING.md)
- `npm test`
- `npm run build`
- `npm run e2e` (real-browser checks of layout, accessibility and offline; run `npx playwright install chromium` once per machine;
  the checks serve the game on port 4173, so in a second worktree run `E2E_PORT=4174 npm run e2e`)

GitHub runs all of these on every pull request (.github/workflows/checks.yml). A pull request
with a red check doesn't get merged.

## Code style
- Keep game rules and logic separate from UI, so the rules can be unit tested.
- Every new rule or feature gets a test.
- Every new screen gets an entry in e2e/screens.ts, so the layout and accessibility checks cover it.
- Anything new that animates gets a step in e2e/motion.spec.ts, the one browser check that plays with
  animations on (the others turn them off, so they can't see a layout that only breaks mid-animation).
- Tests and browser checks use the fixed sample buildings in src/test/buildings.json, never the real
  list in src/data/buildings.json, so adding or removing real buildings can't break them.
- No new dependencies unless the task needs them; note why in LOG.md.
- The API lives in `worker/` (see API.md). Its tests run against a real local database, so a
  change to a route gets a test there. Public replies must never carry denial counts.

## Safety
- Never add secrets, tokens or personal data to the repo.
- Don't delete or rewrite other people's work outside your task.
