/**
 * Whether this build talks to the API at all. On by default; build with VITE_API=off for a
 * host that only serves files (see DEPLOY.md), and the app sends nothing and hides leaderboards.
 */
export function apiEnabled(env: Record<string, string | undefined> = import.meta.env): boolean {
  return (env.VITE_API ?? '').trim().toLowerCase() !== 'off'
}
