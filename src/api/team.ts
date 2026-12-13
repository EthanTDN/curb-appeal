// Reads GET /api/team-stats (see API.md): every building's approvals, denials and matches.
// Only accounts on BuildSD's team list get an answer; for everyone else the API says the page
// doesn't exist, and so does the app.
import { PERIODS, type Period, type Which } from './leaderboard'

export interface Counts {
  approvals: number
  denials: number
  matches: number
}

export interface TeamStats {
  period: Period
  which: Which
  /** First day covered (YYYY-MM-DD), or null for all time. */
  from: string | null
  to: string
  /** Every building swiped in the period, most swiped first. */
  buildings: (Counts & { building: string })[]
  /** Day-by-day totals, oldest first (the last 90 days at most). */
  days: (Counts & { day: string })[]
}

/** Resolves to null when the signed-in account isn't on the team (or nobody is signed in). */
export type LoadTeamStats = (period: Period, which: Which) => Promise<TeamStats | null>

export const TEAM_STATS_URL = '/api/team-stats'

const count = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0

function rows<K extends string>(value: unknown, key: K): (Counts & Record<K, string>)[] | null {
  if (!Array.isArray(value)) return null
  const out: (Counts & Record<K, string>)[] = []
  for (const item of value as Record<string, unknown>[]) {
    if (!item || typeof item[key] !== 'string' || !count(item.approvals) || !count(item.denials) || !count(item.matches)) return null
    out.push({ [key]: item[key], approvals: item.approvals, denials: item.denials, matches: item.matches } as Counts & Record<K, string>)
  }
  return out
}

export function parseTeamStats(body: unknown): TeamStats | null {
  const b = body as Record<string, unknown> | null
  if (!b || typeof b !== 'object') return null
  const buildings = rows(b.buildings, 'building')
  const days = rows(b.days, 'day')
  if (!buildings || !days) return null
  if (!(PERIODS as readonly unknown[]).includes(b.period) || (b.which !== 'current' && b.which !== 'previous')) return null
  if ((b.from !== null && typeof b.from !== 'string') || typeof b.to !== 'string') return null
  return { period: b.period as Period, which: b.which, from: b.from, to: b.to, buildings, days }
}

export function teamStatsLoader(
  getToken: () => Promise<string | null>,
  fetchFn: typeof fetch = (...args) => fetch(...args),
  url: string = TEAM_STATS_URL,
): LoadTeamStats {
  return async (period, which) => {
    const token = await getToken()
    if (!token) return null
    const res = await fetchFn(`${url}?period=${period}&which=${which}`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      cache: 'no-store',
    })
    if (res.status === 404) return null
    if (!res.ok) throw new Error(`Team stats request failed (HTTP ${res.status})`)
    const stats = parseTeamStats(await res.json().catch(() => null))
    if (!stats) throw new Error('Team stats reply was not understood')
    return stats
  }
}

export const swipes = (c: Counts) => c.approvals + c.denials

/** Approvals as a share of swipes, as a whole percent; null when there are no swipes. */
export function approvalRate(c: Counts): number | null {
  return swipes(c) === 0 ? null : Math.round((c.approvals / swipes(c)) * 100)
}

export function sum(list: Counts[]): Counts {
  return list.reduce<Counts>((t, c) => ({ approvals: t.approvals + c.approvals, denials: t.denials + c.denials, matches: t.matches + c.matches }), { approvals: 0, denials: 0, matches: 0 })
}

export const SORTS = ['swipes', 'approvals', 'denials', 'rate'] as const
export type SortBy = (typeof SORTS)[number]

/** A sorted copy, biggest first. Ties keep the order they came in (most swiped first). */
export function sorted<T extends Counts>(list: T[], by: SortBy): T[] {
  const value = (c: T) => (by === 'swipes' ? swipes(c) : by === 'rate' ? c.approvals / Math.max(1, swipes(c)) : c[by])
  return [...list].sort((a, b) => value(b) - value(a))
}
