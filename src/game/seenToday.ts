// Which of today's matches the player has already opened. The portfolio tags today's matches
// "New" until their profile is opened; at midnight the list starts over, since by then none of
// the matches are today's. Kept on this device only.
import type { KeyValue } from './storage'

export const SEEN_KEY = 'curb-appeal:seen-today'

/** The day (local, YYYY-MM-DD) and the matches opened on it. */
export type SeenToday = { day: string; ids: string[] }

/** The matches opened on `day`. A list from another day counts for nothing. */
export function seenOn(seen: SeenToday | null, day: string): Set<string> {
  return new Set(seen?.day === day ? seen.ids : [])
}

/** The list with `id` opened on `day`. Unchanged (the same object) if it already was. */
export function markSeen(seen: SeenToday | null, id: string, day: string): SeenToday {
  if (seen?.day !== day) return { day, ids: [id] }
  return seen.ids.includes(id) ? seen : { day, ids: [...seen.ids, id] }
}

/** The saved list, or null if there is none or it doesn't make sense. */
export function loadSeen(kv: KeyValue): SeenToday | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(kv.get(SEEN_KEY) ?? 'null')
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object') return null
  const { day, ids } = parsed as Record<string, unknown>
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string')) return null
  return { day, ids: ids as string[] }
}

export function saveSeen(kv: KeyValue, seen: SeenToday): void {
  kv.set(SEEN_KEY, JSON.stringify(seen))
}

export function clearSeen(kv: KeyValue): void {
  kv.remove(SEEN_KEY)
}
