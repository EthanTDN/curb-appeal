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

export function looksValid(x: unknown): x is GameState {
  const s = x as GameState
  return (
    !!s && s.version === 1 && typeof s.day === 'string' && typeof s.swipesToday === 'number' &&
    Array.isArray(s.seenToday) && Array.isArray(s.matches) && typeof s.totals === 'object'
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
