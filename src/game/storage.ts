// Saves progress on the device. The app talks to a tiny key-value interface,
// so tests can use an in-memory fake and a server can replace it later.
import { newState, rollover, type GameState } from './game'

export interface KeyValue {
  get(key: string): string | null
  set(key: string, value: string): void
  remove(key: string): void
}

export const STORAGE_KEY = 'curb-appeal:v1'
export const INTRO_KEY = 'curb-appeal:intro-seen'

export function browserStorage(): KeyValue {
  try {
    const ls = window.localStorage
    const probe = '__curb-appeal-probe__'
    ls.setItem(probe, '1')
    ls.removeItem(probe)
    return { get: (k) => ls.getItem(k), set: (k, v) => ls.setItem(k, v), remove: (k) => ls.removeItem(k) }
  } catch {
    return memoryStorage() // private mode or blocked storage: play without saving
  }
}

export function memoryStorage(initial: Record<string, string> = {}): KeyValue {
  const data = new Map(Object.entries(initial))
  return {
    get: (k) => data.get(k) ?? null,
    set: (k, v) => void data.set(k, v),
    remove: (k) => void data.delete(k),
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const isIds = (v: unknown) => Array.isArray(v) && v.every((id) => typeof id === 'string')
/** An object whose listed fields have the listed types. */
const has = (v: unknown, fields: Record<string, string>) => isObject(v) && Object.entries(fields).every(([k, type]) => typeof v[k] === type)
const optional = (v: unknown, fields: Record<string, string>) => v === undefined || has(v, fields)

/** Whether a saved or synced game has every part the rules read, each of the right kind. */
export function looksValid(x: unknown): x is GameState {
  if (!isObject(x)) return false
  const s = x as Partial<Record<keyof GameState, unknown>>
  return (
    s.version === 1 && typeof s.day === 'string' && typeof s.swipesToday === 'number' &&
    isIds(s.seenToday) && (s.approvedToday === undefined || isIds(s.approvedToday)) &&
    Array.isArray(s.matches) && s.matches.every((m) => has(m, { id: 'string', at: 'string' })) &&
    isObject(s.totals) && typeof s.totals.approved === 'number' && typeof s.totals.denied === 'number' &&
    (s.lastSeen === undefined || isObject(s.lastSeen)) &&
    optional(s.streak, { count: 'number', lastDay: 'string' }) &&
    optional(s.last, { day: 'string', id: 'string', direction: 'string', at: 'string' }) &&
    optional(s.undo, { day: 'string', id: 'string' })
  )
}

export function loadState(kv: KeyValue, now: Date): GameState {
  try {
    const parsed: unknown = JSON.parse(kv.get(STORAGE_KEY) ?? 'null')
    if (looksValid(parsed)) return rollover(parsed, now)
  } catch {
    // corrupted save: start over rather than crash
  }
  return newState(now)
}

export function saveState(kv: KeyValue, state: GameState): void {
  kv.set(STORAGE_KEY, JSON.stringify(state))
}

export function clearState(kv: KeyValue): void {
  kv.remove(STORAGE_KEY)
}

/** The intro shows once, on a first visit. Players with saved progress already know the game. */
export function shouldShowIntro(kv: KeyValue): boolean {
  return kv.get(INTRO_KEY) !== '1' && kv.get(STORAGE_KEY) === null
}

export function markIntroSeen(kv: KeyValue): void {
  kv.set(INTRO_KEY, '1')
}
