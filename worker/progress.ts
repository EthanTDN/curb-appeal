// GET, PUT and DELETE /api/progress: a signed-in player's saved game, so a portfolio follows
// its owner from phone to laptop. See "Signed-in players" in API.md.
//
// The row is keyed by the hash of the account id (worker/hash.ts), like everything else here.
// What is stored is the game state the app already keeps on the device: building ids, dates
// and counts. No name, email or account id.
import { DAILY_APPROVALS, DAILY_SEEN, streakOf, type GameState, type Match, type Streak } from '../src/game/game'
import { mergeProgress } from '../src/game/merge'
import { newerRecord, parseProfileRecord, type ProfileRecord } from '../src/game/profile'
import type { D1 } from './db'
import { addDays, isDay } from './time'

export const MAX_PROGRESS_BYTES = 64 * 1024
/** More entries than any real save has: the lists can only hold buildings that have shipped. */
export const MAX_LIST = 2000
const MAX_COUNT = 1_000_000_000

export interface Saved {
  /** null when the account has nothing saved, or has reset its progress. */
  progress: GameState | null
  /** Goes up by one each time the account resets its progress (see saveProgress). */
  epoch: number
}

const count = (v: unknown, max = MAX_COUNT): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max
const time = (v: unknown): v is string => typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v))

/** The known ids in a list, once each; null if it isn't a list of strings or is longer than `max`. */
function idList(value: unknown, max: number, known: (id: string) => boolean): string[] | null {
  if (!Array.isArray(value) || value.length > max || value.some((v) => typeof v !== 'string')) return null
  return [...new Set(value as string[])].filter(known)
}

/**
 * Checks a game state sent by the app and rebuilds it from the fields the game uses, so
 * nothing else can be stored. A state that isn't the right shape is refused as a whole;
 * entries for buildings that have never shipped are dropped quietly.
 */
export function parseProgress(value: unknown, today: string, known: (id: string) => boolean): GameState | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const v = value as Record<string, unknown>
  if (v.version !== 1) return null
  // Phones anywhere in the world are within a day of San Diego's date.
  if (!isDay(v.day) || v.day < addDays(today, -1) || v.day > addDays(today, 1)) return null

  const seenToday = idList(v.seenToday, DAILY_SEEN, known)
  // Saves from before approvals had their own limit don't have this list; the game then
  // counts every swipe so far today as an approval.
  const approved = v.approvedToday === undefined ? undefined : idList(v.approvedToday, DAILY_APPROVALS, known)
  if (!seenToday || approved === null) return null

  if (!Array.isArray(v.matches) || v.matches.length > MAX_LIST) return null
  const matches: Match[] = []
  for (const m of v.matches as unknown[]) {
    if (!m || typeof m !== 'object') return null
    const { id, at } = m as Record<string, unknown>
    if (typeof id !== 'string' || !time(at)) return null
    if (known(id)) matches.push({ id, at })
  }

  const totals = v.totals as Record<string, unknown> | null
  if (!totals || typeof totals !== 'object' || !count(totals.approved) || !count(totals.denied)) return null

  const state: GameState = {
    version: 1,
    day: v.day,
    swipesToday: seenToday.length,
    seenToday,
    matches,
    totals: { approved: totals.approved, denied: totals.denied },
  }
  if (approved) state.approvedToday = approved

  if (v.lastSeen !== undefined) {
    if (!v.lastSeen || typeof v.lastSeen !== 'object' || Array.isArray(v.lastSeen)) return null
    const entries = Object.entries(v.lastSeen as Record<string, unknown>)
    if (entries.length > MAX_LIST || entries.some(([, day]) => !isDay(day))) return null
    const kept = entries.filter(([id]) => known(id)) as [string, string][]
    if (kept.length) state.lastSeen = Object.fromEntries(kept)
  }

  if (v.streak !== undefined) {
    const s = v.streak as Streak | null
    if (!s || typeof s !== 'object' || !count(s.count) || s.count < 1 || !isDay(s.lastDay)) return null
    // The longest streak so far: optional, and never shorter than the one running.
    if (s.best !== undefined && (!count(s.best) || s.best < s.count)) return null
    state.streak = streakOf(s.count, s.lastDay, s.best ?? 0)
  }

  // "Second thoughts" (undo() in src/game/game.ts). Both only matter on the day they were made.
  if (v.last !== undefined) {
    const l = v.last as Record<string, unknown> | null
    if (!l || typeof l !== 'object' || !isDay(l.day) || typeof l.id !== 'string') return null
    if (l.direction !== 'approve' && l.direction !== 'deny') return null
    if (!time(l.at)) return null
    if (l.day === v.day && seenToday.includes(l.id)) state.last = { day: l.day, id: l.id, direction: l.direction, at: l.at }
  }
  if (v.undo !== undefined) {
    const u = v.undo as Record<string, unknown> | null
    if (!u || typeof u !== 'object' || !isDay(u.day) || typeof u.id !== 'string') return null
    if (u.redone !== undefined && typeof u.redone !== 'boolean') return null
    if (u.day === v.day && known(u.id)) state.undo = u.redone ? { day: u.day, id: u.id, redone: true } : { day: u.day, id: u.id }
  }
  return state
}

export function parseEpoch(value: unknown): { ok: true; epoch: number | null } | { ok: false } {
  if (value === null || value === undefined) return { ok: true, epoch: null }
  return count(value) ? { ok: true, epoch: value } : { ok: false }
}

interface Row {
  state: string | null
  epoch: number
}

function stored(row: Row | null): Saved {
  let progress: GameState | null = null
  try {
    progress = row?.state ? (JSON.parse(row.state) as GameState) : null
  } catch {
    // A row that can't be read is treated as empty; the next save replaces it.
  }
  return { progress, epoch: row?.epoch ?? 0 }
}

export async function loadProgress(db: D1, player: string): Promise<Saved> {
  return stored(await db.prepare('SELECT state, epoch FROM progress WHERE player_hash = ?1').bind(player).first<Row>())
}

/** Noon on a YYYY-MM-DD day, in whatever zone this code runs in: the game's rules only read its date. */
function noon(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

/**
 * Merges a device's progress into the account's and stores the result. Merging uses the same
 * rules as the app (src/game/merge.ts), so saving twice, or from two devices in either order,
 * ends in the same place.
 *
 * `clientEpoch` is the epoch the device saw at its last sync, or null on its first. A device
 * that is behind (the account was reset from another device since) has its progress
 * discarded instead of merged: `replaced` tells it to take the account's state as it is.
 * Without this, a reset would be undone by the next device to sync.
 */
export async function saveProgress(db: D1, player: string, incoming: GameState, clientEpoch: number | null, nowSeconds: number): Promise<Saved & { replaced: boolean }> {
  const before = await loadProgress(db, player)
  if (clientEpoch !== null && clientEpoch < before.epoch) return { ...before, replaced: true }

  // Two devices can disagree about today's date by a day. The later one wins, so a save from
  // a phone that is behind can't bring back yesterday's swipes as today's.
  const day = before.progress && before.progress.day > incoming.day ? before.progress.day : incoming.day
  const merged = mergeProgress(before.progress ?? incoming, incoming, noon(day))
  const state = JSON.stringify(merged)
  if (before.progress && JSON.stringify(before.progress) === state) return { progress: merged, epoch: before.epoch, replaced: false }

  const write = await db
    .prepare(
      `INSERT INTO progress (player_hash, state, epoch, updated) VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT (player_hash) DO UPDATE SET state = ?2, updated = ?4 WHERE epoch = ?3`,
    )
    .bind(player, state, before.epoch, nowSeconds)
    .run()
  // Nothing written: the account was reset while this request was being handled.
  if (write.meta.changes === 0) return { ...(await loadProgress(db, player)), replaced: true }
  return { progress: merged, epoch: before.epoch, replaced: false }
}

/** Removes the saved game and moves the epoch on, so other devices drop their copies too. */
export async function resetProgress(db: D1, player: string, nowSeconds: number): Promise<number> {
  const row = await db
    .prepare(
      `INSERT INTO progress (player_hash, state, epoch, updated) VALUES (?1, NULL, 1, ?2)
       ON CONFLICT (player_hash) DO UPDATE SET state = NULL, epoch = epoch + 1, updated = ?2
       RETURNING epoch`,
    )
    .bind(player, nowSeconds)
    .first<{ epoch: number }>()
  return row?.epoch ?? 1
}

// ---------- The dating profile ----------
//
// Saved alongside the game but apart from it: its own table, no epoch. The record is checked
// and rebuilt by the same code the app uses (parseProfileRecord in src/game/profile.ts), which
// keeps only what a player picks from lists. The name they type never reaches the server.

export async function loadProfileRecord(db: D1, player: string): Promise<ProfileRecord | null> {
  const row = await db.prepare('SELECT record FROM profiles WHERE player_hash = ?1').bind(player).first<{ record: string }>()
  if (!row) return null
  try {
    return parseProfileRecord(JSON.parse(row.record))
  } catch {
    return null // unreadable: treated as empty; the next save replaces it
  }
}

/**
 * Keeps whichever is newer, the account's record or the device's, and returns it. `incoming`
 * is null when the device has nothing to say (it never had a profile).
 */
export async function saveProfileRecord(db: D1, player: string, incoming: ProfileRecord | null): Promise<ProfileRecord | null> {
  const before = await loadProfileRecord(db, player)
  if (!incoming || newerRecord(before, incoming) !== incoming) return before
  // The condition repeats the rule in the database, so two devices saving at once can't
  // leave the older edit in place. ISO times in UTC sort as text.
  await db
    .prepare(
      `INSERT INTO profiles (player_hash, record, updated_at) VALUES (?1, ?2, ?3)
       ON CONFLICT (player_hash) DO UPDATE SET record = ?2, updated_at = ?3 WHERE ?3 > profiles.updated_at`,
    )
    .bind(player, JSON.stringify(incoming), incoming.updatedAt)
    .run()
  return loadProfileRecord(db, player)
}

