// GET /api/leaderboard: the most-approved buildings, neighborhoods and building types.
// Public boards never carry a denial count, and a building or neighborhood is listed only if
// it is approved at least as often as the site-wide average. So however few buildings there
// are, a board is never the whole ranking and can't be read from the bottom as a "most denied"
// list (see Decisions in API.md). Building types are six broad categories, not anyone's
// project, and are all listed. The score that orders a board is never sent: with approvals and
// a score, anyone could work out an entry's swipe count, and from that its denials.
import type { BuildingInfo } from './api'
import type { D1 } from './db'
import { addDays, monthOf, weekOf } from './time'

/** Anything with fewer swipes than this in the period is left off the boards. */
export const MIN_SWIPES = 20
/** How many imaginary average swipes every entry starts with; see score(). */
export const SMOOTHING = 5
export const TOP_BUILDINGS = 10
export const TOP_NEIGHBORHOODS = 5

export const PERIODS = ['week', 'month', 'all'] as const
export type Period = (typeof PERIODS)[number]
export type Which = 'current' | 'previous'

/** Seconds a computed board is reused. A period in progress changes; a finished one barely does. */
export const TTL_SECONDS: Record<Which, number> = { current: 600, previous: 3600 }

export interface Tally {
  approvals: number
  swipes: number
}

export interface TotalsRow {
  building_id: string
  approvals: number
  denials: number
}

export interface Ranked {
  key: string
  approvals: number
  score: number
}

/** The dates a board covers. `from` is null for all time. */
export function periodRange(period: Period, which: Which, today: string): { from: string | null; to: string } {
  if (period === 'all') return { from: null, to: today }
  if (period === 'week') return weekOf(which === 'current' ? today : addDays(today, -7))
  const thisMonth = monthOf(today)
  return which === 'current' ? thisMonth : monthOf(addDays(thisMonth.from, -1))
}

/**
 * A smoothed approval rate: every entry starts with SMOOTHING swipes at the site-wide
 * average, so 1 approval out of 1 swipe doesn't outrank 400 out of 500.
 */
export function score(t: Tally, average: number): number {
  return (t.approvals + SMOOTHING * average) / (t.swipes + SMOOTHING)
}

/**
 * The top `limit` entries with enough swipes, best first. Ties go to more approvals, then name.
 * With `favouritesOnly`, entries approved less often than the site-wide average are left out,
 * as is anything with no approvals at all.
 */
export function rankTop(tallies: ReadonlyMap<string, Tally>, average: number, limit: number, favouritesOnly = false): Ranked[] {
  return [...tallies]
    .filter(([, t]) => t.swipes >= MIN_SWIPES)
    .filter(([, t]) => !favouritesOnly || (t.approvals > 0 && t.approvals >= average * t.swipes))
    .map(([key, t]) => ({ key, approvals: t.approvals, score: Math.round(score(t, average) * 1000) / 1000 }))
    .sort((a, b) => b.score - a.score || b.approvals - a.approvals || a.key.localeCompare(b.key))
    .slice(0, limit)
}

function add(map: Map<string, Tally>, key: string, t: Tally) {
  const sum = map.get(key) ?? { approvals: 0, swipes: 0 }
  map.set(key, { approvals: sum.approvals + t.approvals, swipes: sum.swipes + t.swipes })
}

/** Turns per-building totals into the three boards. Buildings no longer in the game are ignored. */
export function boards(rows: readonly TotalsRow[], buildings: readonly BuildingInfo[]) {
  const info = new Map(buildings.map((b) => [b.id, b]))
  const byBuilding = new Map<string, Tally>()
  const byNeighborhood = new Map<string, Tally>()
  const byLandUse = new Map<string, Tally>()
  const all: Tally = { approvals: 0, swipes: 0 }
  for (const row of rows) {
    const b = info.get(row.building_id)
    if (!b) continue
    const t = { approvals: row.approvals, swipes: row.approvals + row.denials }
    add(byBuilding, b.id, t)
    add(byNeighborhood, b.neighborhood, t)
    add(byLandUse, b.landUse, t)
    all.approvals += t.approvals
    all.swipes += t.swipes
  }
  const average = all.swipes > 0 ? all.approvals / all.swipes : 0
  // Best first, with approvals only. The scores stay here (see the note at the top).
  return {
    buildings: rankTop(byBuilding, average, TOP_BUILDINGS, true).map(({ key, approvals }) => ({ building: key, approvals })),
    neighborhoods: rankTop(byNeighborhood, average, TOP_NEIGHBORHOODS, true).map(({ key, approvals }) => ({ neighborhood: key, approvals })),
    landUses: rankTop(byLandUse, average, Infinity).map(({ key, approvals }) => ({ landUse: key, approvals })),
  }
}

export type LeaderboardQuery = { ok: true; period: Period; which: Which } | { ok: false }

export function parseQuery(params: URLSearchParams): LeaderboardQuery {
  const period = params.get('period') ?? 'week'
  const which = params.get('which') ?? 'current'
  if (!(PERIODS as readonly string[]).includes(period)) return { ok: false }
  if (which !== 'current' && which !== 'previous') return { ok: false }
  // All time has no "previous".
  return { ok: true, period: period as Period, which: period === 'all' ? 'current' : which }
}

/**
 * The response body as JSON text. Computed boards are kept in the cache table, so however
 * many people look, the totals are recounted at most once per TTL.
 */
export async function leaderboardJson(db: D1, buildings: readonly BuildingInfo[], period: Period, which: Which, now: Date, today: string): Promise<string> {
  const { from, to } = periodRange(period, which, today)
  const key = `leaderboard:${period}:${which}:${from ?? 'all'}`
  const seconds = Math.floor(now.getTime() / 1000)
  const cached = await db.prepare('SELECT body FROM cache WHERE key = ?1 AND expires > ?2').bind(key, seconds).first<{ body: string }>()
  if (cached) return cached.body

  const sums = 'SELECT building_id, SUM(approvals) AS approvals, SUM(denials) AS denials FROM daily_totals'
  const query = from === null ? db.prepare(`${sums} GROUP BY building_id`) : db.prepare(`${sums} WHERE day >= ?1 AND day <= ?2 GROUP BY building_id`).bind(from, to)
  const rows = (await query.all<TotalsRow>()).results
  const body = JSON.stringify({ period, which, from, to, updated: now.toISOString(), minSwipes: MIN_SWIPES, ...boards(rows, buildings) })
  await db
    .prepare('INSERT INTO cache (key, body, expires) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET body = excluded.body, expires = excluded.expires')
    .bind(key, body, seconds + TTL_SECONDS[which])
    .run()
  return body
}
