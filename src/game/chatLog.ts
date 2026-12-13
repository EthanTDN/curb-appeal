// What is kept of the chats with matches: which reply the player picked in each round. Kept apart
// from the chat's lines (src/game/chat.ts, src/data/chatLines.ts), so the game's main script can
// show where each chat stands without carrying the lines, which load with the chat itself.
import type { KeyValue } from './storage'

export const CHATS_KEY = 'curb-appeal:chats'

/** Rounds in every chat, and replies offered in each. src/game/chat.test.ts checks them against the lines. */
export const CHAT_ROUNDS = 3
export const CHAT_REPLIES = 3

/** For each building the player has opened a chat with, the reply picked in each round so far. */
export type ChatLog = Record<string, number[]>

/** Where a chat stands: the building's first message unread, under way, or over. */
export type ChatStatus = 'new' | 'open' | 'over'

export function chatStatus(log: ChatLog, id: string): ChatStatus {
  const picks = log[id]
  if (!picks) return 'new'
  return picks.length < CHAT_ROUNDS ? 'open' : 'over'
}

/** Opening a chat marks the building's first message as read. */
export function openChat(log: ChatLog, id: string): ChatLog {
  return log[id] ? log : { ...log, [id]: [] }
}

/** The matched buildings whose first message hasn't been read yet. */
export function unreadChats(log: ChatLog, matchedIds: readonly string[]): Set<string> {
  return new Set(matchedIds.filter((id) => !log[id]))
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
  for (const [id, picks] of Object.entries(parsed)) {
    if (!Array.isArray(picks) || picks.length > CHAT_ROUNDS) continue
    if (!picks.every((p) => Number.isInteger(p) && p >= 0 && p < CHAT_REPLIES)) continue
    log[id] = picks as number[]
  }
  return log
}

export function saveChats(kv: KeyValue, log: ChatLog): void {
  kv.set(CHATS_KEY, JSON.stringify(log))
}

export function clearChats(kv: KeyValue): void {
  kv.remove(CHATS_KEY)
}
