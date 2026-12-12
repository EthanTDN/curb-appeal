// Game rules as pure functions: no React, no storage. Every rule here has a test.
import type { Building, Rarity } from '../data/schema'
import { hashString, seededRandom, shuffled } from './random'

/** Approvals (right swipes) a player can make each day. Denying is free. */
export const DAILY_APPROVALS = 10
/** Buildings a player can be shown each day, whatever they decide. */
export const DAILY_SEEN = 40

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
  /** Local date (YYYY-MM-DD) that the "today" fields belong to. */
  day: string
  /** How many buildings were decided today. Always seenToday.length; kept for older saves. */
  swipesToday: number
  /** Buildings decided today, approved or denied. */
  seenToday: string[]
  /**
   * Buildings approved today. Missing in saves from before approvals had their own limit;
   * those count every swipe so far today as an approval (see approvedToday()).
   */
  approvedToday?: string[]
  /**
   * The local date each unmatched building was last shown, so buildings the player hasn't
   * seen come first and denied ones go to the back of the line.
   */
  lastSeen?: Record<string, string>
  matches: Match[]
  totals: { approved: number; denied: number }
  /** Consecutive days with at least one swipe. Missing in saves from before streaks existed. */
  streak?: Streak
}

export interface Streak {
  count: number
  /** Local date (YYYY-MM-DD) of the most recent day with a swipe. */
  lastDay: string
}

/** The local calendar date, so the daily limit resets at the player's midnight. */
export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** The local date before a YYYY-MM-DD day key. Calendar math, so month ends and DST are fine. */
export function previousDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return dayKey(new Date(y, m - 1, d - 1))
}

/** The streak as it stands now: it survives until the end of the day after the last swipe. */
export function currentStreak(state: GameState, now: Date): number {
  const s = state.streak
  if (!s) return 0
  const today = dayKey(now)
  return s.lastDay === today || s.lastDay === previousDay(today) ? s.count : 0
}

/** Whether today's swipe has already kept the streak going. */
export function streakDoneToday(state: GameState, now: Date): boolean {
  return state.streak?.lastDay === dayKey(now)
}

/** The streak after swiping today: same day keeps it, the next day adds one, a gap starts over. */
export function extendStreak(streak: Streak | undefined, today: string): Streak {
  if (streak?.lastDay === today) return streak
  if (streak?.lastDay === previousDay(today)) return { count: streak.count + 1, lastDay: today }
  return { count: 1, lastDay: today }
}

export function newState(now: Date): GameState {
  return { version: 1, day: dayKey(now), swipesToday: 0, seenToday: [], approvedToday: [], matches: [], totals: { approved: 0, denied: 0 } }
}

/** Starts a fresh day if the date has changed since the state was saved. */
export function rollover(state: GameState, now: Date): GameState {
  const day = dayKey(now)
  return state.day === day ? state : { ...state, day, swipesToday: 0, seenToday: [], approvedToday: [] }
}

/** Buildings approved today. Older saves didn't record this, so all of today's swipes count. */
export function approvedToday(state: GameState): string[] {
  return state.approvedToday ?? state.seenToday
}

export function approvalsLeft(state: GameState, now: Date): number {
  return Math.max(0, DAILY_APPROVALS - approvedToday(rollover(state, now)).length)
}

/** How many more buildings the player can be shown today. */
export function seenLeft(state: GameState, now: Date): number {
  return Math.max(0, DAILY_SEEN - rollover(state, now).seenToday.length)
}

export type DayEnd = 'out-of-approvals' | 'seen-limit'

/** Why today's swiping is over, or null if the player can keep going. */
export function dayEnd(state: GameState, now: Date): DayEnd | null {
  if (approvalsLeft(state, now) === 0) return 'out-of-approvals'
  if (seenLeft(state, now) === 0) return 'seen-limit'
  return null
}

export interface DaySummary {
  approved: number
  denied: number
  /** Ids of the buildings matched today, oldest first. */
  matched: string[]
}

/** What the player did today, for the end-of-day screen. */
export function daySummary(state: GameState, now: Date): DaySummary {
  const today = rollover(state, now)
  const approved = approvedToday(today).length
  return {
    approved,
    denied: Math.max(0, today.seenToday.length - approved),
    matched: state.matches.filter((m) => dayKey(new Date(m.at)) === today.day).map((m) => m.id),
  }
}

export function isMatched(state: GameState, id: string): boolean {
  return state.matches.some((m) => m.id === id)
}

/**
 * Buildings still to show today, in order. Excludes ones already seen today and ones you've
 * matched with. Buildings you've never been shown come first, then the ones you saw longest
 * ago, so a denied building doesn't return until the rest have had their turn. Within each of
 * those groups the order is shuffled per day, and stays the same across reloads.
 */
export function deck(state: GameState, buildings: readonly Building[], now: Date): Building[] {
  const s = rollover(state, now)
  const last = s.lastSeen ?? {}
  return shuffled(buildings, seededRandom(hashString(s.day)))
    .filter((b) => !s.seenToday.includes(b.id) && !isMatched(s, b.id))
    .sort((a, b) => (last[a.id] ?? '').localeCompare(last[b.id] ?? '')) // stable: keeps the shuffle within ties
}

export type SwipeResult =
  | { ok: true; state: GameState; matched: boolean }
  | { ok: false; error: 'no-approvals-left' | 'seen-limit' | 'already-seen' | 'already-matched' }

/**
 * Records a decision. The day is over, for approving and denying alike, once the player has
 * used all their approvals or been shown DAILY_SEEN buildings; until then denying is free.
 * Approving rolls for a match: by default with the building's rarity chance;
 * the app passes a higher `chance` when the building is the player's type (see fit.ts).
 * `rand` returns a number in [0, 1); pass a seeded one in tests.
 */
export function swipe(
  state: GameState,
  building: Building,
  direction: Direction,
  now: Date,
  rand: () => number = Math.random,
  chance: number = MATCH_CHANCE[building.rarity],
): SwipeResult {
  const s = rollover(state, now)
  const approved = approvedToday(s)
  if (approved.length >= DAILY_APPROVALS) return { ok: false, error: 'no-approvals-left' }
  if (s.seenToday.length >= DAILY_SEEN) return { ok: false, error: 'seen-limit' }
  if (s.seenToday.includes(building.id)) return { ok: false, error: 'already-seen' }
  if (isMatched(s, building.id)) return { ok: false, error: 'already-matched' }

  const matched = direction === 'approve' && rand() < chance
  const lastSeen = { ...s.lastSeen }
  if (matched) delete lastSeen[building.id] // matched buildings never come back
  else lastSeen[building.id] = s.day
  const next: GameState = {
    ...s,
    swipesToday: s.seenToday.length + 1,
    seenToday: [...s.seenToday, building.id],
    approvedToday: direction === 'approve' ? [...approved, building.id] : approved,
    lastSeen,
    matches: matched ? [...s.matches, { id: building.id, at: now.toISOString() }] : s.matches,
    totals: {
      approved: s.totals.approved + (direction === 'approve' ? 1 : 0),
      denied: s.totals.denied + (direction === 'deny' ? 1 : 0),
    },
    streak: extendStreak(s.streak, s.day),
  }
  return { ok: true, state: next, matched }
}

/** Milliseconds until the player's next local midnight, when approvals refill. */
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
