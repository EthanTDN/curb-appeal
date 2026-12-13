// Game rules as pure functions: no React, no storage. Every rule here has a test.
import type { Building, Rarity } from '../data/schema'
import { buildingOfTheDay } from './featured'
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
  /** The most recent decision, so a denial can be taken back (see undo()). */
  last?: LastSwipe
  /** "Second thoughts": the one denial taken back on `day`. */
  undo?: Undo
}

export interface LastSwipe {
  /** Local date (YYYY-MM-DD) of the decision. */
  day: string
  id: string
  direction: Direction
  /** ISO timestamp, so the later of two devices' decisions can be told apart. */
  at: string
}

export interface Undo {
  /** Local date (YYYY-MM-DD) the undo was used. One a day. */
  day: string
  /** The building whose denial was taken back. */
  id: string
  /** True once that building has been decided again. Until then it sits on top of the deck. */
  redone?: boolean
}

export interface Streak {
  count: number
  /** Local date (YYYY-MM-DD) of the most recent day with a swipe. */
  lastDay: string
  /** The longest the streak has ever been. Missing in saves from before it was kept: the count stands in. */
  best?: number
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

/** The local date after a YYYY-MM-DD day key. */
export function nextDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return dayKey(new Date(y, m - 1, d + 1))
}

/**
 * Whether a streak's last day counts as today: it is today, or tomorrow, which happens when the
 * local date goes back a day (flying west over the date line, or the clock set back). A last day
 * further ahead came from a clock that was wrong and doesn't hold the streak up.
 */
function lastDayIsToday(lastDay: string, today: string): boolean {
  return lastDay === today || lastDay === nextDay(today)
}

/** The streak as it stands now: it survives until the end of the day after the last swipe. */
export function currentStreak(state: GameState, now: Date): number {
  const s = state.streak
  if (!s) return 0
  const today = dayKey(now)
  return lastDayIsToday(s.lastDay, today) || s.lastDay === previousDay(today) ? s.count : 0
}

/** Streak lengths that get a word of congratulation, and the word. */
const MILESTONES: Record<number, string> = { 7: 'a full week', 30: 'a whole month', 100: 'triple digits', 365: 'a full year' }

/** What a streak of exactly `count` days is called on the day it gets there, or null on an ordinary day. */
export function streakMilestone(count: number): string | null {
  return MILESTONES[count] ?? null
}

/** Whether today's swipe has already kept the streak going. */
export function streakDoneToday(state: GameState, now: Date): boolean {
  return !!state.streak && lastDayIsToday(state.streak.lastDay, dayKey(now))
}

/** The streak after swiping today: same day (or a day the date went back to) keeps it, the next day adds one, a gap starts over. */
export function extendStreak(streak: Streak | undefined, today: string): Streak {
  if (streak && lastDayIsToday(streak.lastDay, today)) return streak
  const count = streak?.lastDay === previousDay(today) ? streak.count + 1 : 1
  return streakOf(count, today, bestStreak(streak))
}

/**
 * A streak in its one written form: `best` is there only while the record is longer than the
 * streak now running, so two devices that agree always save the same thing.
 */
export function streakOf(count: number, lastDay: string, best: number): Streak {
  return best > count ? { count, lastDay, best } : { count, lastDay }
}

/** The longest streak so far, whether or not it is still running. */
export function bestStreak(streak: Streak | undefined): number {
  return streak ? Math.max(streak.best ?? 0, streak.count) : 0
}

export interface PlayerNumbers {
  approved: number
  denied: number
  matches: number
  /** Longest streak, in days. */
  bestStreak: number
  /** Share of approvals that were approved back, as a whole percent; null until there are enough to mean something. */
  yesBack: number | null
}

/** How many approvals it takes before "approved you back N% of the time" is worth saying. */
export const YES_BACK_MIN = 5

/** The player's all-time numbers, for the You page. */
export function playerNumbers(state: GameState): PlayerNumbers {
  const { approved, denied } = state.totals
  const matches = state.matches.length
  return {
    approved,
    denied,
    matches,
    bestStreak: bestStreak(state.streak),
    yesBack: approved >= YES_BACK_MIN ? Math.min(100, Math.round((matches / approved) * 100)) : null,
  }
}

export function newState(now: Date): GameState {
  return { version: 1, day: dayKey(now), swipesToday: 0, seenToday: [], approvedToday: [], matches: [], totals: { approved: 0, denied: 0 } }
}

/** Starts a fresh day if the date has changed since the state was saved. */
export function rollover(state: GameState, now: Date): GameState {
  const day = dayKey(now)
  if (state.day === day) return state
  // Yesterday's last swipe and undo are no use today.
  const { last: _last, undo: _undo, ...kept } = state
  return { ...kept, day, swipesToday: 0, seenToday: [], approvedToday: [] }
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
  // A building brought back by undo() already has its place among today's buildings.
  if (seenLeft(state, now) === 0 && !reopened(state, now)) return 'seen-limit'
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
 * The building whose denial was taken back today and that hasn't been decided again yet, or
 * null. It stays in seenToday (it still uses one of the day's places) but may be swiped once more.
 */
export function reopened(state: GameState, now: Date): string | null {
  const s = rollover(state, now)
  const u = s.undo
  if (!u || u.day !== s.day || u.redone || !s.seenToday.includes(u.id)) return null
  // Approved on another device in the meantime: there is nothing left to decide.
  return approvedToday(s).includes(u.id) || isMatched(s, u.id) ? null : u.id
}

export type UndoResult =
  | { ok: true; state: GameState; id: string }
  | { ok: false; error: 'nothing-to-undo' | 'was-approved' | 'used-today' | 'out-of-approvals' }

/**
 * "Second thoughts": takes back the last swipe, once per local day, and only if it was a
 * denial. An approval can't be undone, or players could re-roll for a match until they got
 * one. The building goes back on top of the deck in the place it already had among today's
 * buildings (so it works even after the last building of the day); no approval is handed
 * back, because none was spent.
 */
export function undo(state: GameState, now: Date): UndoResult {
  const s = rollover(state, now)
  if (s.undo?.day === s.day) return { ok: false, error: 'used-today' }
  const last = s.last
  if (!last || last.day !== s.day || !s.seenToday.includes(last.id)) return { ok: false, error: 'nothing-to-undo' }
  if (last.direction === 'approve' || approvedToday(s).includes(last.id) || isMatched(s, last.id)) return { ok: false, error: 'was-approved' }
  // With no approvals left the building could only be denied again. (The limit on buildings
  // shown doesn't stop an undo: the building keeps the place it already had.)
  if (approvalsLeft(s, now) === 0) return { ok: false, error: 'out-of-approvals' }
  const { last: _last, ...rest } = s
  return { ok: true, id: last.id, state: { ...rest, undo: { day: s.day, id: last.id } } }
}

/** The building the Undo button would bring back right now, or null. */
export function undoable(state: GameState, now: Date): string | null {
  const r = undo(state, now)
  return r.ok ? r.id : null
}

/**
 * Buildings still to show today, in order. Excludes ones already seen today and ones you've
 * matched with. Buildings you've never been shown come first, then the ones you saw longest
 * ago, so a denied building doesn't return until the rest have had their turn. Within each of
 * those groups the order is shuffled per day, and stays the same across reloads.
 * Two things go ahead of that order: the building of the day (src/game/featured.ts), which
 * opens everyone's deck unless they've matched with it, and above it a building brought back
 * by undo(), until it is decided again.
 */
export function deck(state: GameState, buildings: readonly Building[], now: Date): Building[] {
  const s = rollover(state, now)
  const last = s.lastSeen ?? {}
  const again = reopened(s, now)
  const rest = shuffled(buildings, seededRandom(hashString(s.day)))
    .filter((b) => !s.seenToday.includes(b.id) && !isMatched(s, b.id))
    .sort((a, b) => (last[a.id] ?? '').localeCompare(last[b.id] ?? '')) // stable: keeps the shuffle within ties
  const featured = buildingOfTheDay(buildings, s.day)
  const first = featured ? rest.find((b) => b.id === featured.id) : undefined
  const ordered = first ? [first, ...rest.filter((b) => b !== first)] : rest
  const back = again ? buildings.find((b) => b.id === again) : undefined
  return back ? [back, ...ordered] : ordered
}

/** The part of the deck the player can still reach before the day's limit on buildings shown. */
export function todaysDeck(state: GameState, buildings: readonly Building[], now: Date): Building[] {
  // A building brought back by undo() doesn't use up another of the day's places. (Only if it is
  // still in the list: a building retired since then gives no extra place to another one.)
  const cards = deck(state, buildings, now)
  const again = reopened(state, now)
  return cards.slice(0, seenLeft(state, now) + (again && cards[0]?.id === again ? 1 : 0))
}

/** Which of today's buildings the top card is, e.g. 12 of 40, given todaysDeck()'s cards. */
export function deckPosition(state: GameState, cards: number, now: Date): { n: number; of: number } {
  const seen = rollover(state, now).seenToday.length - (reopened(state, now) ? 1 : 0)
  return { n: seen + 1, of: seen + cards }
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
  // A building brought back by undo() already has its place among today's buildings and its
  // denial in the totals; deciding it again changes the decision, not the counts.
  const again = reopened(s, now) === building.id
  if (approved.length >= DAILY_APPROVALS) return { ok: false, error: 'no-approvals-left' }
  if (!again && s.seenToday.length >= DAILY_SEEN) return { ok: false, error: 'seen-limit' }
  if (!again && s.seenToday.includes(building.id)) return { ok: false, error: 'already-seen' }
  if (isMatched(s, building.id)) return { ok: false, error: 'already-matched' }

  const approve = direction === 'approve'
  const matched = approve && rand() < chance
  const lastSeen = { ...s.lastSeen }
  if (matched) delete lastSeen[building.id] // matched buildings never come back
  else lastSeen[building.id] = s.day
  const seenToday = again ? s.seenToday : [...s.seenToday, building.id]
  const next: GameState = {
    ...s,
    swipesToday: seenToday.length,
    seenToday,
    approvedToday: approve ? [...approved, building.id] : approved,
    lastSeen,
    matches: matched ? [...s.matches, { id: building.id, at: now.toISOString() }] : s.matches,
    // All-time counts only ever go up, which is what lets two devices' counts be merged
    // (src/game/merge.ts). So a denial that was taken back stays counted, and deciding the
    // building again adds only an approval.
    totals: {
      approved: s.totals.approved + (approve ? 1 : 0),
      denied: s.totals.denied + (approve || again ? 0 : 1),
    },
    streak: extendStreak(s.streak, s.day),
    last: { day: s.day, id: building.id, direction, at: now.toISOString() },
  }
  if (again && s.undo) next.undo = { ...s.undo, redone: true }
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
