// What is kept of the chats with matches, and where each one stands. Kept apart from the chat's
// lines (src/game/chat.ts, src/data/chatLines.ts), so the game's main script can show where each
// chat stands without carrying the lines, which load with the chat itself.
//
// A chat lasts a week: seven days of three rounds each. Day 1 opens the moment you match. Each
// later day opens on the calendar day after the one before it was finished, so a player who
// skips a day picks up where they left off instead of missing a day of the chat.
import type { KeyValue } from './storage'

export const CHATS_KEY = 'curb-appeal:chats'

/** Days in every chat, rounds in each day, and replies offered in each round. src/game/chat.test.ts checks them against the lines. */
export const CHAT_DAYS = 7
export const ROUNDS_PER_DAY = 3
export const CHAT_ROUNDS = CHAT_DAYS * ROUNDS_PER_DAY
export const CHAT_REPLIES = 3

/** One building's chat. */
export interface ChatEntry {
  /** The reply picked in each round so far, across all days. */
  picks: number[]
  /** The local date (YYYY-MM-DD) each day of the chat was finished on. */
  finished: string[]
  /** How many days of the chat have had their first message read. */
  read: number
}

/** The chats the player has opened, by building id. */
export type ChatLog = Record<string, ChatEntry>

/**
 * Where a chat stands: a day's first message waiting to be read, a day under way, today's rounds
 * done and the next day not open until tomorrow, or the whole week over.
 */
export type ChatStatus = 'new' | 'open' | 'waiting' | 'over'

const EMPTY: ChatEntry = { picks: [], finished: [], read: 0 }

/** The days of the chat finished so far. */
export function daysDone(e: ChatEntry): number {
  return e.finished.length
}

/** Whether a day of the chat is open now: under way, or ready to start. */
function dayOpen(e: ChatEntry, today: string): boolean {
  const done = daysDone(e)
  if (done >= CHAT_DAYS) return false
  if (e.picks.length > done * ROUNDS_PER_DAY) return true
  return done === 0 || e.finished[done - 1] < today
}

/** How many rounds of the chat can be seen now: every finished day, plus the open one. */
export function roundsOpen(e: ChatEntry | undefined, today: string): number {
  const entry = e ?? EMPTY
  const done = daysDone(entry)
  return Math.min(CHAT_ROUNDS, (done + (dayOpen(entry, today) ? 1 : 0)) * ROUNDS_PER_DAY)
}

export function chatStatus(log: ChatLog, id: string, today: string): ChatStatus {
  const e = log[id] ?? EMPTY
  const done = daysDone(e)
  if (done >= CHAT_DAYS) return 'over'
  if (!dayOpen(e, today)) return 'waiting'
  return e.read > done ? 'open' : 'new'
}

/** Opening a chat marks the open day's first message as read. */
export function openChat(log: ChatLog, id: string, today: string): ChatLog {
  const e = log[id] ?? EMPTY
  const done = daysDone(e)
  if (!dayOpen(e, today) || e.read > done) return log[id] ? log : { ...log, [id]: e }
  return { ...log, [id]: { ...e, read: done + 1 } }
}

/** The entry with one more reply picked. Finishing a day's last round dates that day. Checking the choice is up to chat.ts. */
export function withPick(e: ChatEntry | undefined, choice: number, today: string): ChatEntry {
  const entry = e ?? EMPTY
  const picks = [...entry.picks, choice]
  const finished = picks.length % ROUNDS_PER_DAY === 0 ? [...entry.finished, today] : entry.finished
  return { picks, finished, read: Math.max(entry.read, entry.finished.length + 1) }
}

/** The matched buildings with a day's first message waiting to be read. */
export function unreadChats(log: ChatLog, matchedIds: readonly string[], today: string): Set<string> {
  return new Set(matchedIds.filter((id) => chatStatus(log, id, today) === 'new'))
}

const isDate = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
const isPick = (p: unknown) => Number.isInteger(p) && (p as number) >= 0 && (p as number) < CHAT_REPLIES

/** One saved entry, if it makes sense. Chats saved before chats lasted a week were a list of picks. */
function entryFrom(saved: unknown): ChatEntry | null {
  if (Array.isArray(saved)) {
    if (saved.length > ROUNDS_PER_DAY || !saved.every(isPick)) return null
    // A finished first day from back then: the second day is open now.
    const finished = saved.length === ROUNDS_PER_DAY ? ['2000-01-01'] : []
    return { picks: saved as number[], finished, read: 1 }
  }
  if (!saved || typeof saved !== 'object') return null
  const { picks, finished, read } = saved as Record<string, unknown>
  if (!Array.isArray(picks) || picks.length > CHAT_ROUNDS || !picks.every(isPick)) return null
  if (!Array.isArray(finished) || !finished.every(isDate)) return null
  if (finished.length !== Math.floor(picks.length / ROUNDS_PER_DAY)) return null
  if (!Number.isInteger(read) || (read as number) < 0 || (read as number) > CHAT_DAYS) return null
  return { picks: picks as number[], finished: finished as string[], read: read as number }
}

/** The saved chats, keeping only entries that make sense. */
export function loadChats(kv: KeyValue): ChatLog {
  let parsed: unknown
  try {
    parsed = JSON.parse(kv.get(CHATS_KEY) ?? '{}')
  } catch {
    return {}
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
  const log: ChatLog = {}
  for (const [id, saved] of Object.entries(parsed)) {
    const entry = entryFrom(saved)
    if (entry) log[id] = entry
  }
  return log
}

export function saveChats(kv: KeyValue, log: ChatLog): void {
  kv.set(CHATS_KEY, JSON.stringify(log))
}

export function clearChats(kv: KeyValue): void {
  kv.remove(CHATS_KEY)
}
