// Reads GET /api/leaderboard (see API.md) and checks the reply before the page trusts it.

export const PERIODS = ['week', 'month', 'all'] as const
export type Period = (typeof PERIODS)[number]
export type Which = 'current' | 'previous'

/** One entry of a board. Boards arrive best first; the reply carries no score (API.md). */
export interface Ranked {
  approvals: number
}

export interface Leaderboard {
  period: Period
  which: Which
  /** First day covered (YYYY-MM-DD), or null for all time. */
  from: string | null
  to: string
  /** Anything with fewer swipes than this in the period is left off. */
  minSwipes: number
  buildings: (Ranked & { building: string })[]
  neighborhoods: (Ranked & { neighborhood: string })[]
  landUses: (Ranked & { landUse: string })[]
}

export type LoadLeaderboard = (period: Period, which: Which) => Promise<Leaderboard>

export const LEADERBOARD_URL = '/api/leaderboard'

function list<K extends string>(value: unknown, key: K): (Ranked & Record<K, string>)[] | null {
  if (!Array.isArray(value)) return null
  const out: (Ranked & Record<K, string>)[] = []
  for (const item of value as Record<string, unknown>[]) {
    if (!item || typeof item[key] !== 'string' || typeof item.approvals !== 'number') return null
    out.push({ [key]: item[key], approvals: item.approvals } as Ranked & Record<K, string>)
  }
  return out
}

/** The board if the reply has the expected shape, otherwise null (a static host may answer with a web page). */
export function parseLeaderboard(body: unknown): Leaderboard | null {
  const b = body as Record<string, unknown> | null
  if (!b || typeof b !== 'object') return null
  const buildings = list(b.buildings, 'building')
  const neighborhoods = list(b.neighborhoods, 'neighborhood')
  const landUses = list(b.landUses, 'landUse')
  if (!buildings || !neighborhoods || !landUses) return null
  if (!(PERIODS as readonly unknown[]).includes(b.period) || (b.which !== 'current' && b.which !== 'previous')) return null
  if ((b.from !== null && typeof b.from !== 'string') || typeof b.to !== 'string' || typeof b.minSwipes !== 'number') return null
  return { period: b.period as Period, which: b.which, from: b.from, to: b.to, minSwipes: b.minSwipes, buildings, neighborhoods, landUses }
}

export function leaderboardLoader(fetchFn: typeof fetch = (...args) => fetch(...args), url: string = LEADERBOARD_URL): LoadLeaderboard {
  return async (period, which) => {
    const res = await fetchFn(`${url}?period=${period}&which=${which}`, { headers: { Accept: 'application/json' } })
    if (!res.ok) throw new Error(`Leaderboard request failed (HTTP ${res.status})`)
    const board = parseLeaderboard(await res.json().catch(() => null))
    if (!board) throw new Error('Leaderboard reply was not understood')
    return board
  }
}

const utc = (day: string) => new Date(`${day}T00:00:00Z`)
const monthDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const monthYear = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** What the board covers, in words: "This week, Dec 7 – 13", "November 2026", "All time". */
export function rangeLabel(board: Pick<Leaderboard, 'period' | 'which' | 'from' | 'to'>): string {
  if (board.period === 'all' || board.from === null) return 'All time'
  if (board.period === 'month') return monthYear.format(utc(board.from))
  const sameMonth = board.from.slice(0, 7) === board.to.slice(0, 7)
  const end = sameMonth ? String(utc(board.to).getUTCDate()) : monthDay.format(utc(board.to))
  return `${board.which === 'current' ? 'This week' : 'Last week'}, ${monthDay.format(utc(board.from))} – ${end}`
}

/** A title for the board's number one: "This week's most approved", "Most approved of all time". */
export function topHeading(board: Pick<Leaderboard, 'period' | 'which'>): string {
  if (board.period === 'all') return 'Most approved of all time'
  return `${board.which === 'current' ? 'This' : 'Last'} ${board.period}'s most approved`
}

/** The board's dates on their own: "Dec 7 – 13", "November 2026", and nothing for all time. */
export function datesLabel(board: Pick<Leaderboard, 'period' | 'which' | 'from' | 'to'>): string {
  if (board.period === 'all' || board.from === null) return ''
  return rangeLabel(board).replace(/^(This|Last) week, /, '')
}
