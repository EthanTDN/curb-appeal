// GET /api/team-stats: what the BuildSD team sees and the public never does: denials, match
// counts and day-by-day totals. Only for signed-in BuildSD accounts listed in the settings.
import type { D1 } from './db'
import { periodRange, type Period, type Which } from './leaderboard'
import type { VerifiedUser } from './verifyIdToken'

/** How many days of history the all-time view lists day by day. */
export const ALL_TIME_DAYS = 90

const listed = (setting: string | undefined) => (setting ?? '').split(',').map((s) => s.trim()).filter(Boolean)

/**
 * Whether this signed-in account is on the team: its user id is in TEAM_UIDS, or its email
 * is in TEAM_EMAILS and Firebase has verified it. An unverified email proves nothing, since
 * anyone can register an account under any address.
 */
export function isTeamMember(user: VerifiedUser, settings: { TEAM_UIDS?: string; TEAM_EMAILS?: string }): boolean {
  if (listed(settings.TEAM_UIDS).includes(user.uid)) return true
  const emails = listed(settings.TEAM_EMAILS).map((e) => e.toLowerCase())
  return !!user.email && user.emailVerified === true && emails.includes(user.email.toLowerCase())
}

interface Counts {
  approvals: number
  denials: number
  matches: number
}

export async function teamStats(db: D1, period: Period, which: Which, now: Date, today: string) {
  const { from, to } = periodRange(period, which, today)
  const sums = 'SUM(approvals) AS approvals, SUM(denials) AS denials, SUM(matches) AS matches FROM daily_totals'
  const where = from === null ? '' : 'WHERE day >= ?1 AND day <= ?2'
  const bind = (sql: string) => (from === null ? db.prepare(sql) : db.prepare(sql).bind(from, to))
  const [buildings, days] = await db.batch([
    bind(`SELECT building_id AS building, ${sums} ${where} GROUP BY building_id ORDER BY SUM(approvals + denials) DESC, building_id`),
    bind(`SELECT day, ${sums} ${where} GROUP BY day ORDER BY day DESC LIMIT ${ALL_TIME_DAYS}`),
  ])
  return {
    period,
    which,
    from,
    to,
    updated: now.toISOString(),
    // Every building that was swiped in the period, including ones since retired from the game.
    buildings: buildings.results as unknown as (Counts & { building: string })[],
    days: (days.results as unknown as (Counts & { day: string })[]).reverse(),
  }
}
