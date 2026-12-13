// Portfolio numbers and filters as pure functions, so the page stays simple and tested.
import { LAND_USES, RARITIES, type Building, type LandUse, type Rarity } from '../data/schema'
import { dayKey, previousDay, type GameState } from './game'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * When the player matched with a building, in words for "matched ...": "today", "yesterday",
 * "Dec 3", or "Dec 3, 2025" for another year. Days are the player's own calendar days. Null when
 * they haven't matched, or the saved date can't be read.
 */
export function matchedWhen(state: GameState, id: string, now: Date): string | null {
  const match = state.matches.find((m) => m.id === id)
  const at = match ? new Date(match.at) : null
  if (!at || Number.isNaN(at.getTime())) return null
  const day = dayKey(at)
  const today = dayKey(now)
  if (day === today) return 'today'
  if (day === previousDay(today)) return 'yesterday'
  const date = `${MONTHS[at.getMonth()]} ${at.getDate()}`
  return at.getFullYear() === now.getFullYear() ? date : `${date}, ${at.getFullYear()}`
}

/** Matched buildings, in the order they were matched. Matches for buildings no longer in the list are skipped. */
export function matchedBuildings(state: GameState, buildings: readonly Building[]): Building[] {
  const byId = new Map(buildings.map((b) => [b.id, b]))
  return state.matches.map((m) => byId.get(m.id)).filter((b): b is Building => !!b)
}

export interface PortfolioStats {
  /** How many of each rarity you have, out of how many exist in the pool. */
  rarity: Record<Rarity, { have: number; total: number }>
  /** Land uses you have at least one of, most first. */
  landUse: { landUse: LandUse; count: number }[]
}

/** `pool` is every building you could have (all of them, or one neighborhood's). */
export function portfolioStats(matched: readonly Building[], pool: readonly Building[]): PortfolioStats {
  const rarity = Object.fromEntries(
    RARITIES.map((r) => [r, { have: matched.filter((b) => b.rarity === r).length, total: pool.filter((b) => b.rarity === r).length }]),
  ) as PortfolioStats['rarity']
  const landUse = LAND_USES
    .map((landUse) => ({ landUse, count: matched.filter((b) => b.landUse === landUse).length }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count)
  return { rarity, landUse }
}

/** Neighborhoods in the portfolio with how many buildings each, most first, then A to Z. */
export function neighborhoodCounts(matched: readonly Building[]): { name: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const b of matched) counts.set(b.neighborhood, (counts.get(b.neighborhood) ?? 0) + 1)
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

/** How many neighborhood chips fit the filter row before the rest move behind "More". */
export const CHIPS_IN_ROW = 8

/**
 * Which neighborhoods get a chip in the filter row. Up to CHIPS_IN_ROW all do. Past that the row
 * shows the ones with the most matches, one fewer than the limit to leave room for "More", and
 * `more` counts the rest. The chosen neighborhood always has a chip, taking the last place if it
 * wouldn't otherwise.
 */
export function filterChips<H extends { name: string }>(hoods: readonly H[], picked: string | null, limit = CHIPS_IN_ROW): { row: H[]; more: number } {
  if (hoods.length <= limit) return { row: [...hoods], more: 0 }
  const row = hoods.slice(0, limit - 1)
  const chosen = picked === null ? undefined : hoods.find((h) => h.name === picked)
  if (chosen && !row.includes(chosen)) row[row.length - 1] = chosen
  return { row, more: hoods.length - row.length }
}

/** The order the portfolio shows them in: rarest first, and within a rarity the newest match first. */
export function rarestFirst(matched: readonly Building[]): Building[] {
  const rank = (b: Building) => RARITIES.length - RARITIES.indexOf(b.rarity)
  // `matched` is oldest first, so reversing it puts the newest first; the sort keeps that order within a rarity.
  return [...matched].reverse().sort((a, b) => rank(a) - rank(b))
}

/** Buildings in one neighborhood, or all of them when `neighborhood` is null. */
export function inNeighborhood<T extends { neighborhood: string }>(list: readonly T[], neighborhood: string | null): T[] {
  return neighborhood === null ? [...list] : list.filter((b) => b.neighborhood === neighborhood)
}
