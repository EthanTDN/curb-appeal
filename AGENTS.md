# Rules for AI agents

These apply to Claude, Codex and Gemini alike. Read GOAL.md first.

## Workflow
- Work only on the task you were given. Small, focused changes.
- Never push, never touch the main branch, never open PRs. The runner does that.
- Update TASKS.md (check off your task) and append to LOG.md before committing.
- If something is unclear, write it in LOG.md instead of guessing big.

## Checks (must pass before committing)
<!-- Fill in once the project has a stack, e.g.: -->
- `npm ci` (if dependencies changed)
- `npm run check-data` (validates src/data/buildings.json)
- `npm test`
- `npm run build`

## Code style
- Keep game rules and logic separate from UI, so the rules can be unit tested.
- Every new rule or feature gets a test.
- No new dependencies unless the task needs them; note why in LOG.md.

## Safety
- Never add secrets, tokens or personal data to the repo.
- Don't delete or rewrite other people's work outside your task.
