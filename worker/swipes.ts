// POST /api/swipes: checks a batch of swipes and counts the ones that pass. See API.md.
import { DAILY_APPROVALS, DAILY_SEEN, type Direction } from '../src/game/game'
import type { D1, D1Statement } from './db'
import { addDays, isDay } from './time'

export const MAX_EVENTS_PER_REQUEST = 50
export const MAX_BODY_BYTES = 16 * 1024
/** Raw swipes older than this many days are deleted; daily totals are kept. */
export const RAW_SWIPE_DAYS = 30

export interface SwipeEvent {
  building: string
  direction: Direction
  matched: boolean
  day: string
}

export type ParsedSwipes = { ok: true; device: string; events: SwipeEvent[] } | { ok: false }

const DEVICE = /^[A-Za-z0-9-]{16,64}$/

/**
 * Reads a request body. A body that isn't the right shape is refused as a whole; a single
 * event that fails a check is dropped quietly, so one bad event never blocks the rest.
 */
export function parseSwipes(body: unknown, today: string, isBuilding: (id: string) => boolean): ParsedSwipes {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false }
  const { device, events } = body as { device?: unknown; events?: unknown }
  if (typeof device !== 'string' || !DEVICE.test(device)) return { ok: false }
  if (!Array.isArray(events) || events.length > MAX_EVENTS_PER_REQUEST) return { ok: false }

  const earliest = addDays(today, -1)
  const latest = addDays(today, 1)
  const kept: SwipeEvent[] = []
  for (const e of events as unknown[]) {
    if (!e || typeof e !== 'object') continue
    const { building, direction, matched, day } = e as Record<string, unknown>
    if (typeof building !== 'string' || !isBuilding(building)) continue
    if (direction !== 'approve' && direction !== 'deny') continue
    // Phones anywhere in the world are within a day of San Diego's date.
    if (!isDay(day) || day < earliest || day > latest) continue
    kept.push({ building, direction, matched: direction === 'approve' && matched === true, day })
  }
  return { ok: true, device, events: kept }
}

/**
 * One insert per event. The daily limits are part of the statement itself and a batch runs
 * as one transaction, so two requests arriving together can't slip past them. A repeat of a
 * swipe already stored (same player, building and day) is ignored, with one exception:
 * an approval replaces that day's denial of the same building. That is the game's "second
 * thoughts" (undo() in src/game/game.ts), and it never goes the other way, so an approval
 * can't be taken back to roll for a match again. The replaced swipe keeps its place among the
 * day's ${DAILY_SEEN}; the approval still has to fit under the day's ${DAILY_APPROVALS}.
 */
export function insertStatements(db: D1, player: string, events: readonly SwipeEvent[]): D1Statement[] {
  const today = 'FROM swipes WHERE player_hash = ?1 AND day = ?2'
  const sql = `
    INSERT INTO swipes (player_hash, day, building_id, direction, matched)
    SELECT ?1, ?2, ?3, ?4, ?5
    WHERE (?4 = 'deny' OR (SELECT COUNT(*) ${today} AND direction = 'approve') < ${DAILY_APPROVALS})
      AND ((SELECT COUNT(*) ${today}) < ${DAILY_SEEN} OR EXISTS (SELECT 1 ${today} AND building_id = ?3))
    ON CONFLICT (player_hash, day, building_id) DO UPDATE SET direction = 'approve', matched = excluded.matched
      WHERE swipes.direction = 'deny' AND excluded.direction = 'approve'`
  return events.map((e) => db.prepare(sql).bind(player, e.day, e.building, e.direction, e.matched ? 1 : 0))
}

/** Stores the events that pass the limits and returns how many were new or replaced a denial. */
export async function storeSwipes(db: D1, player: string, events: readonly SwipeEvent[]): Promise<number> {
  if (events.length === 0) return 0
  const results = await db.batch(insertStatements(db, player, events))
  // `changes` also counts the row the trigger touches, so anything above zero is one swipe.
  return results.filter((r) => r.meta.changes > 0).length
}

/**
 * Deletes raw swipes older than RAW_SWIPE_DAYS and expired cache rows, at most once a day
 * across all running Workers: only the first caller of the day gets to claim it.
 */
export function cleaner() {
  const done = new WeakMap<object, string>()
  return async function cleanUp(db: D1, today: string, nowSeconds: number): Promise<boolean> {
    if (done.get(db) === today) return false
    const claim = await db
      .prepare(`INSERT INTO meta (key, value) VALUES ('cleaned', ?1) ON CONFLICT (key) DO UPDATE SET value = ?1 WHERE value < ?1`)
      .bind(today)
      .run()
    done.set(db, today)
    if (claim.meta.changes === 0) return false
    await db.batch([
      db.prepare('DELETE FROM swipes WHERE day < ?1').bind(addDays(today, -RAW_SWIPE_DAYS)),
      db.prepare('DELETE FROM cache WHERE expires < ?1').bind(nowSeconds),
    ])
    return true
  }
}
