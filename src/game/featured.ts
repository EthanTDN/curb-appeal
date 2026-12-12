// The building of the day: one building, the same for every player on a given date, that
// goes first in the deck. Pure, so the pick can be tested and predicted.
import type { Building } from '../data/schema'
import { hashString, seededRandom, shuffled } from './random'

/** Whole days from 1970-01-01 to a YYYY-MM-DD date. */
export function dayNumber(day: string): number {
  const [y, m, d] = day.split('-').map(Number)
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000)
}

const order = (ids: readonly string[], seed: string) => shuffled(ids, seededRandom(hashString(`building-of-the-day:${seed}`)))

/**
 * The building of the day for a local date (YYYY-MM-DD), or null if there are no buildings.
 *
 * The days are dealt out in rounds as long as the list, and in each round every building gets
 * exactly one day. The list is split once into two halves; each round runs through the first
 * half and then the second, each reshuffled for that round. So the order differs from round
 * to round, yet a building always waits more than half the list's length before its next
 * turn: with 200 buildings, at least 101 days.
 *
 * The pick depends only on the date and on which buildings exist, not on their order in the
 * list or on the player. (Adding or retiring a building deals the days out afresh from then on.)
 */
export function buildingOfTheDay<B extends Pick<Building, 'id'>>(buildings: readonly B[], day: string): B | null {
  // Plain sort: by character code, the same on every device.
  const ids = buildings.map((b) => b.id).sort()
  const n = ids.length
  if (n === 0) return null
  const d = dayNumber(day)
  const round = Math.floor(d / n)
  const turn = ((d % n) + n) % n
  const all = order(ids, 'halves')
  const half = Math.floor(n / 2)
  const id = turn < half ? order(all.slice(0, half), `${round}:a`)[turn] : order(all.slice(half), `${round}:b`)[turn - half]
  return buildings.find((b) => b.id === id) ?? null
}
