// Swipes waiting to be sent to the API (see API.md), kept on the device so nothing is lost
// when the player is offline or closes the app. Pure rules plus storage; sender.ts does the sending.
import { dayKey, previousDay, type Direction } from '../game/game'
import type { KeyValue } from '../game/storage'

export const DEVICE_KEY = 'curb-appeal:device'
export const OUTBOX_KEY = 'curb-appeal:outbox'
/** Send once this many swipes are waiting. */
export const BATCH_SIZE = 5
/** The most the API takes in one request. */
export const MAX_PER_REQUEST = 50

export interface SwipeEvent {
  building: string
  direction: Direction
  matched: boolean
  /** The player's local date (YYYY-MM-DD) when they swiped. */
  day: string
}

function randomId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // Pages not served over https have no randomUUID: build the same shape from random bytes.
  const hex = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * A random id for this device, made on first use. It is tied to nothing else, the server
 * stores only a keyed hash of it, and clearing site data replaces it.
 */
export function deviceId(kv: KeyValue, makeId: () => string = randomId): string {
  const saved = kv.get(DEVICE_KEY)
  if (saved && /^[A-Za-z0-9-]{16,64}$/.test(saved)) return saved
  const id = makeId()
  try {
    kv.set(DEVICE_KEY, id)
  } catch {
    // storage is full or blocked: the id lasts for this visit only
  }
  return id
}

function isEvent(x: unknown): x is SwipeEvent {
  const e = x as SwipeEvent
  return !!e && typeof e.building === 'string' && (e.direction === 'approve' || e.direction === 'deny') && typeof e.matched === 'boolean' && typeof e.day === 'string'
}

export function loadOutbox(kv: KeyValue): SwipeEvent[] {
  try {
    const parsed: unknown = JSON.parse(kv.get(OUTBOX_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isEvent) : []
  } catch {
    return []
  }
}

export function saveOutbox(kv: KeyValue, events: readonly SwipeEvent[]): void {
  try {
    if (events.length) kv.set(OUTBOX_KEY, JSON.stringify(events))
    else kv.remove(OUTBOX_KEY)
  } catch {
    // storage is full or blocked: these swipes just don't get counted
  }
}

const same = (a: SwipeEvent, b: SwipeEvent) => a.building === b.building && a.day === b.day

/** Adds a swipe. A building can only be swiped once a day, so a repeat replaces the old entry. */
export function withSwipe(events: readonly SwipeEvent[], event: SwipeEvent): SwipeEvent[] {
  return [...events.filter((e) => !same(e, event)), event]
}

/** The queue without the swipes that were just sent. */
export function withoutSent(events: readonly SwipeEvent[], sent: readonly SwipeEvent[]): SwipeEvent[] {
  return events.filter((e) => !sent.some((s) => same(e, s)))
}

/**
 * Swipes still worth sending: the API only takes today's and yesterday's, so anything older
 * (the player was offline for days) is dropped rather than sent to be refused.
 */
export function fresh(events: readonly SwipeEvent[], now: Date): SwipeEvent[] {
  const yesterday = previousDay(dayKey(now))
  return events.filter((e) => e.day >= yesterday)
}
