import { describe, expect, it } from 'vitest'
import { buildingOfTheDay, dayNumber } from './featured'
import { seededRandom, shuffled } from './random'

const list = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `b-${String(i).padStart(3, '0')}` }))
/** The YYYY-MM-DD date `offset` days after 2026-12-01. */
const day = (offset: number) => new Date(Date.UTC(2026, 11, 1 + offset)).toISOString().slice(0, 10)
const picks = (n: number, days: number, from = 0) => Array.from({ length: days }, (_, i) => buildingOfTheDay(list(n), day(from + i))!.id)

describe('dayNumber', () => {
  it('counts whole days, across months, years and leap days', () => {
    expect(dayNumber('1970-01-01')).toBe(0)
    expect(dayNumber('1970-01-02')).toBe(1)
    expect(dayNumber('2027-01-01') - dayNumber('2026-12-31')).toBe(1)
    expect(dayNumber('2028-03-01') - dayNumber('2028-02-28')).toBe(2)
    expect(dayNumber('2026-12-12')).toBe(20799)
  })
})

describe('buildingOfTheDay', () => {
  it('is the same building all day for everyone: it depends only on the date and the list', () => {
    const a = buildingOfTheDay(list(50), '2026-12-12')
    expect(buildingOfTheDay(list(50), '2026-12-12')).toEqual(a)
    // Whatever order the list arrives in.
    const mixed = shuffled(list(50), seededRandom(7))
    expect(buildingOfTheDay(mixed, '2026-12-12')).toEqual(a)
  })

  it('returns one of the buildings it was given, as given', () => {
    const buildings = list(12).map((b) => ({ ...b, name: `Building ${b.id}` }))
    const pick = buildingOfTheDay(buildings, '2026-12-12')!
    expect(buildings).toContain(pick)
  })

  it('gives every building one day before any gets a second', () => {
    for (const n of [3, 10, 37, 200]) {
      // Start on the first day of a round.
      const start = n - (dayNumber(day(0)) % n)
      const round = picks(n, n, start)
      expect(new Set(round).size, `${n} buildings`).toBe(n)
      expect([...round].sort(), `${n} buildings`).toEqual(list(n).map((b) => b.id))
    }
  })

  it('waits more than half the list before featuring a building again, so never two days running', () => {
    for (const n of [2, 3, 4, 5, 10, 37, 200]) {
      const run = picks(n, n * 12)
      const last = new Map<string, number>()
      let shortest = Infinity
      run.forEach((id, i) => {
        if (last.has(id)) shortest = Math.min(shortest, i - last.get(id)!)
        last.set(id, i)
      })
      expect(shortest, `${n} buildings`).toBeGreaterThanOrEqual(Math.floor(n / 2) + 1)
    }
  })

  it('shuffles each round differently', () => {
    const n = 10
    const start = n - (dayNumber(day(0)) % n)
    expect(picks(n, n, start)).not.toEqual(picks(n, n, start + n))
  })

  it('copes with one building, two, and none', () => {
    expect(buildingOfTheDay([], '2026-12-12')).toBeNull()
    expect(picks(1, 3)).toEqual(['b-000', 'b-000', 'b-000'])
    const two = picks(2, 4)
    expect(two[0]).not.toBe(two[1])
    expect(two.slice(2)).toEqual(two.slice(0, 2))
  })

  it('is pinned: these dates keep these buildings unless the rule is changed on purpose', () => {
    expect(picks(10, 5, 11)).toMatchInlineSnapshot(`
      [
        "b-006",
        "b-009",
        "b-007",
        "b-008",
        "b-000",
      ]
    `)
  })
})
