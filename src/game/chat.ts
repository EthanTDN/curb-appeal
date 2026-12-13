// The chat with a matched building: which lines it uses, what has been said so far, and what is
// kept on the device. Pure. What is saved, and where each chat stands, is in ./chatLog.ts.
//
// A chat is seven days of three rounds (src/data/chatLines.ts). All that is saved is which reply
// the player picked in each round and when each day was finished, so the whole conversation can be
// told again from the building and those picks. A building's lines are picked from its id, so its
// chat never changes.
import { DAY_ENDS, FAREWELLS, ROUNDS, type ChatNeed, type ChatReply, type ChatRound } from '../data/chatLines'
import type { Building } from '../data/schema'
import { hasExtra, heightOf } from './profile'
import { hashString } from './random'
import { ROUNDS_PER_DAY, roundsOpen, withPick, type ChatEntry, type ChatLog } from './chatLog'

export interface ChatMessage {
  /** Who says it, or 'day' for the line that starts each day of the chat ("Day 2"). */
  from: 'them' | 'you' | 'day'
  text: string
}

export interface ChatScript {
  rounds: ChatRound[]
  /** What the building says at the end of each day but the last. */
  dayEnds: string[]
  /** What it says at the end of the week. */
  farewell: string
}

/** Whether a version of a round suits this building. */
export function fits(need: ChatNeed | undefined, b: Building): boolean {
  if (!need) return true
  if (need.statuses && !need.statuses.includes(b.status)) return false
  if (need.landUses && !need.landUses.includes(b.landUse)) return false
  if (need.notLandUses?.includes(b.landUse)) return false
  if (need.extra && !hasExtra(b, need.extra)) return false
  if (need.height && heightOf(b.stats.stories) !== need.height) return false
  return true
}

const fill = (text: string, b: Building) => text.replaceAll('{neighborhood}', b.neighborhood)

function fillRound(round: ChatRound, b: Building): ChatRound {
  const replies = round.replies.map((r) => ({ text: r.text, answer: fill(r.answer, b) })) as [ChatReply, ChatReply, ChatReply]
  return { ask: fill(round.ask, b), replies }
}

const pickOne = <T,>(list: readonly T[], key: string) => list[hashString(key) % list.length]

/** The building's rounds, the end of each day, and its farewell. */
export function chatScript(b: Building): ChatScript {
  const rounds = ROUNDS.map((versions, i) => fillRound(pickOne(versions.filter((v) => fits(v.need, b)), `${b.id}|chat|${i}`), b))
  const days = rounds.length / ROUNDS_PER_DAY
  const dayEnds = Array.from({ length: days - 1 }, (_, d) => pickOne(DAY_ENDS[d], `${b.id}|chat|day-end|${d}`))
  return { rounds, dayEnds, farewell: pickOne(FAREWELLS, `${b.id}|chat|end`) }
}

/** Only the picks that make sense: whole numbers for real replies, at most one per round. */
function usable(picks: readonly number[] | undefined, script: ChatScript): number[] {
  const out: number[] = []
  for (const p of picks ?? []) {
    const round = script.rounds[out.length]
    if (!round || !Number.isInteger(p) || p < 0 || p >= round.replies.length) break
    out.push(p)
  }
  return out
}

/** Everything said so far, oldest first, as far as the days open on `today` go. */
export function chatMessages(b: Building, entry: ChatEntry | undefined, today: string): ChatMessage[] {
  const script = chatScript(b)
  const done = usable(entry?.picks, script)
  const open = roundsOpen(entry, today)
  const out: ChatMessage[] = []
  for (let i = 0; i < script.rounds.length; i++) {
    const day = Math.floor(i / ROUNDS_PER_DAY)
    if (i % ROUNDS_PER_DAY === 0) {
      if (i >= open) break
      out.push({ from: 'day', text: `Day ${day + 1}` })
    }
    const round = script.rounds[i]
    out.push({ from: 'them', text: round.ask })
    if (i === done.length) break
    const reply = round.replies[done[i]]
    out.push({ from: 'you', text: reply.text }, { from: 'them', text: reply.answer })
    if (i % ROUNDS_PER_DAY === ROUNDS_PER_DAY - 1) out.push({ from: 'them', text: script.dayEnds[day] ?? script.farewell })
  }
  return out
}

/** The replies the player can pick now, or null when there's nothing to answer until tomorrow, or ever. */
export function chatReplies(b: Building, entry: ChatEntry | undefined, today: string): string[] | null {
  const script = chatScript(b)
  const next = usable(entry?.picks, script).length
  if (next >= roundsOpen(entry, today)) return null
  const round = script.rounds[next]
  return round ? round.replies.map((r) => r.text) : null
}

/** The player picks a reply. Null if it isn't one of the replies on offer. */
export function answerChat(log: ChatLog, b: Building, choice: number, today: string): ChatLog | null {
  const entry = log[b.id]
  const offered = chatReplies(b, entry, today)
  if (!offered || !Number.isInteger(choice) || choice < 0 || choice >= offered.length) return null
  return { ...log, [b.id]: withPick(entry, choice, today) }
}
