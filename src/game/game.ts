// Game rules as pure functions: no React, no storage. Every rule here has a test.
import type { Building, Rarity } from '../data/schema'
import { hashString, seededRandom, shuffled } from './random'

export const DAILY_SWIPES = 10

/** Chance that a building approves you back, by rarity. */
export const MATCH_CHANCE: Record<Rarity, number> = {
  common: 0.6,
  uncommon: 0.4,
  rare: 0.22,
  landmark: 0.1,
}

export type Direction = 'approve' | 'deny'

export interface Match {
  id: string
  /** ISO timestamp */
  at: string
}

export interface GameState {
  version: 1
  /** Local date (YYYY-MM-DD) that swipesToday and seenToday belong to. */
  day: string
  swipesToday: number
  seenToday: string[]
  matches: Match[]
  totals: { approved: number; denied: number }
}

/** The local calendar date, so the daily limit resets at the player's midnight. */
export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function newState(now: Date): GameState {
  return { version: 1, day: dayKey(now), swipesToday: 0, seenToday: [], matches: [], totals: { approved: 0, denied: 0 } }
}

/** Starts a fresh day if the date has changed since the state was saved. */
export function rollover(state: GameState, now: Date): GameState {
  const day = dayKey(now)
  return state.day === day ? state : { ...state, day, swipesToday: 0, seenToday: [] }
}

export function swipesLeft(state: GameState, now: Date): number {
  return Math.max(0, DAILY_SWIPES - rollover(state, now).swipesToday)
}

export function isMatched(state: GameState, id: string): boolean {
  return state.matches.some((m) => m.id === id)
}

/**
 * Buildings still to show today, in today's order. Excludes ones already seen
 * today and ones you've matched with. The order is shuffled per day but stays
 * the same across reloads.
 */
export function deck(state: GameState, buildings: readonly Building[], now: Date): Building[] {
  const s = rollover(state, now)
  const order = shuffled(buildings, seededRandom(hashString(s.day)))
  return order.filter((b) => !s.seenToday.includes(b.id) && !isMatched(s, b.id))
}

export type SwipeResult =
  | { ok: true; state: GameState; matched: boolean }
  | { ok: false; error: 'no-swipes-left' | 'already-seen' | 'already-matched' }

/**
 * Records a decision. Approving rolls for a match using the building's rarity.
 * `rand` returns a number in [0, 1); pass a seeded one in tests.
 */
export function swipe(
  state: GameState,
  building: Building,
  direction: Direction,
  now: Date,
  rand: () => number = Math.random,
): SwipeResult {
  const s = rollover(state, now)
  if (s.swipesToday >= DAILY_SWIPES) return { ok: false, error: 'no-swipes-left' }
  if (s.seenToday.includes(building.id)) return { ok: false, error: 'already-seen' }
  if (isMatched(s, building.id)) return { ok: false, error: 'already-matched' }

  const matched = direction === 'approve' && rand() < MATCH_CHANCE[building.rarity]
  const next: GameState = {
    ...s,
    swipesToday: s.swipesToday + 1,
    seenToday: [...s.seenToday, building.id],
    matches: matched ? [...s.matches, { id: building.id, at: now.toISOString() }] : s.matches,
    totals: {
      approved: s.totals.approved + (direction === 'approve' ? 1 : 0),
      denied: s.totals.denied + (direction === 'deny' ? 1 : 0),
    },
  }
  return { ok: true, state: next, matched }
}

/** Milliseconds until the player's next local midnight, when swipes refill. */
export function msUntilReset(now: Date): number {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  return midnight.getTime() - now.getTime()
}

export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 60000))
  const h = Math.floor(total / 60)
  const m = total % 60
  return h > 0 ? `${h}h ${m}m` : `${m}m`
}
