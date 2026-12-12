import { describe, expect, it } from 'vitest'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import { newState } from './game'
import { CHIPS_IN_ROW, filterChips, inNeighborhood, matchedBuildings, matchedWhen, neighborhoodCounts, portfolioStats, rarestFirst } from './portfolio'

const all = raw as Building[]
const b = (id: string, over: Partial<Building>): Building => ({ ...all[0], id, ...over })
const pool = [
  b('a', { rarity: 'common', landUse: 'residential', neighborhood: 'North Park' }),
  b('b', { rarity: 'common', landUse: 'mixed-use', neighborhood: 'North Park' }),
  b('c', { rarity: 'rare', landUse: 'residential', neighborhood: 'Hillcrest' }),
  b('d', { rarity: 'landmark', landUse: 'civic', neighborhood: 'Gaslamp Quarter' }),
  b('e', { rarity: 'uncommon', landUse: 'residential', neighborhood: 'Hillcrest' }),
]
const [a, , c, d, e] = pool

describe('matchedBuildings', () => {
  it('lists matches in the order they happened and skips removed buildings', () => {
    const state = { ...newState(new Date()), matches: [{ id: 'c', at: '1' }, { id: 'gone', at: '2' }, { id: 'a', at: '3' }] }
    expect(matchedBuildings(state, pool).map((x) => x.id)).toEqual(['c', 'a'])
  })
})

describe('rarestFirst', () => {
  it('puts landmarks first and commons last', () => {
    expect(rarestFirst([a, e, c, d]).map((x) => x.id)).toEqual(['d', 'c', 'e', 'a'])
  })

  it('shows the newest match first within a rarity', () => {
    const [, b2] = pool
    // Matched in the order a, c, b: of the two commons, b is the newer.
    expect(rarestFirst([a, c, b2]).map((x) => x.id)).toEqual(['c', 'b', 'a'])
  })

  it('leaves the list it was given alone', () => {
    const matched = [a, d]
    rarestFirst(matched)
    expect(matched.map((x) => x.id)).toEqual(['a', 'd'])
  })
})

describe('portfolioStats', () => {
  it('counts each rarity out of how many exist', () => {
    const s = portfolioStats([a, c], pool)
    expect(s.rarity).toEqual({
      common: { have: 1, total: 2 },
      uncommon: { have: 0, total: 1 },
      rare: { have: 1, total: 1 },
      landmark: { have: 0, total: 1 },
    })
  })

  it('totals land uses, most first, leaving out ones you have none of', () => {
    expect(portfolioStats([a, c, d, e], pool).landUse).toEqual([
      { landUse: 'residential', count: 3 },
      { landUse: 'civic', count: 1 },
    ])
    expect(portfolioStats([], pool).landUse).toEqual([])
  })
})

describe('neighborhood filter', () => {
  it('lists neighborhoods by count, then alphabetically', () => {
    expect(neighborhoodCounts([d, a, c, e])).toEqual([
      { name: 'Hillcrest', count: 2 },
      { name: 'Gaslamp Quarter', count: 1 },
      { name: 'North Park', count: 1 },
    ])
  })

  it('filters to one neighborhood, or returns everything for null', () => {
    expect(inNeighborhood([a, c, e], 'Hillcrest')).toEqual([c, e])
    expect(inNeighborhood([a, c, e], null)).toEqual([a, c, e])
    expect(inNeighborhood([a, c, e], 'Nowhere')).toEqual([])
  })

  it('works out totals for a filtered neighborhood against that neighborhood only', () => {
    const s = portfolioStats(inNeighborhood([a, c], 'Hillcrest'), inNeighborhood(pool, 'Hillcrest'))
    expect(s.rarity.rare).toEqual({ have: 1, total: 1 })
    expect(s.rarity.uncommon).toEqual({ have: 0, total: 1 })
    expect(s.rarity.common).toEqual({ have: 0, total: 0 })
  })
})

describe('which neighborhoods get a chip in the filter row', () => {
  // Most matches first, as neighborhoodCounts gives them.
  const hoods = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `Hood ${String(i + 1).padStart(2, '0')}`, count: n - i }))
  const names = (list: { name: string }[]) => list.map((h) => h.name)

  it('gives every neighborhood a chip while they fit', () => {
    expect(filterChips(hoods(CHIPS_IN_ROW), null)).toEqual({ row: hoods(CHIPS_IN_ROW), more: 0 })
    expect(filterChips([], null)).toEqual({ row: [], more: 0 })
  })

  it('keeps the ones with the most matches and counts the rest, leaving room for "More"', () => {
    const { row, more } = filterChips(hoods(30), null)
    expect(names(row)).toEqual(names(hoods(30).slice(0, CHIPS_IN_ROW - 1)))
    expect(more).toBe(30 - (CHIPS_IN_ROW - 1))
  })

  it('always shows the chosen neighborhood, in the last place if it would be behind "More"', () => {
    const { row, more } = filterChips(hoods(30), 'Hood 22')
    expect(names(row)).toEqual([...names(hoods(30).slice(0, CHIPS_IN_ROW - 2)), 'Hood 22'])
    expect(more).toBe(30 - (CHIPS_IN_ROW - 1))
  })

  it('leaves the row alone when the chosen one already has a chip, or is not a neighborhood at all', () => {
    const plain = filterChips(hoods(30), null)
    expect(filterChips(hoods(30), 'Hood 03')).toEqual(plain)
    expect(filterChips(hoods(30), 'Nowhere')).toEqual(plain)
  })
})

describe('matchedWhen', () => {
  // Built from local-time parts, so the test reads the same in any time zone.
  const now = new Date(2026, 11, 12, 10, 0)
  const withMatch = (at: Date) => ({ ...newState(now), matches: [{ id: 'a', at: at.toISOString() }] })

  it('says today and yesterday by the calendar day, not by hours', () => {
    expect(matchedWhen(withMatch(new Date(2026, 11, 12, 0, 5)), 'a', now)).toBe('today')
    expect(matchedWhen(withMatch(new Date(2026, 11, 11, 23, 55)), 'a', now)).toBe('yesterday')
    expect(matchedWhen(withMatch(new Date(2026, 11, 11, 0, 5)), 'a', now)).toBe('yesterday')
  })

  it('gives the date before that, with the year when it is another year', () => {
    expect(matchedWhen(withMatch(new Date(2026, 11, 3, 18, 0)), 'a', now)).toBe('Dec 3')
    expect(matchedWhen(withMatch(new Date(2026, 0, 31, 9, 0)), 'a', now)).toBe('Jan 31')
    expect(matchedWhen(withMatch(new Date(2025, 11, 30, 9, 0)), 'a', now)).toBe('Dec 30, 2025')
  })

  it('is null for a building that is not matched, or a date that cannot be read', () => {
    expect(matchedWhen(withMatch(new Date(2026, 11, 3)), 'b', now)).toBeNull()
    expect(matchedWhen({ ...newState(now), matches: [{ id: 'a', at: 'soon' }] }, 'a', now)).toBeNull()
  })
})
