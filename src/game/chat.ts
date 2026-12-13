// The chat with a matched building: which lines it uses, what has been said so far, and what is
// kept on the device. Pure. What is saved, and where each chat stands, is in ./chatLog.ts.
//
// A chat is three rounds (src/data/chatLines.ts). All that is saved is which reply the player
// picked in each round, so the whole conversation can be told again from the building and those
// picks. A building's lines are picked from its id, so its chat never changes.
import { ROUNDS, SIGN_OFFS, type ChatNeed, type ChatReply, type ChatRound } from '../data/chatLines'
import type { Building } from '../data/schema'
import { hasExtra, heightOf } from './profile'
import { hashString } from './random'
import type { ChatLog } from './chatLog'

export interface ChatMessage {
  from: 'them' | 'you'
  text: string
}

export interface ChatScript {
  rounds: ChatRound[]
  signOff: string
}

/** Whether a version of a round suits this building. */
export function fits(need: ChatNeed | undefined, b: Building): boolean {
  if (!need) return true
  if (need.statuses && !need.statuses.includes(b.status)) return false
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

/** The building's three rounds and its sign-off. */
export function chatScript(b: Building): ChatScript {
  const rounds = ROUNDS.map((versions, i) => {
    const suits = versions.filter((v) => fits(v.need, b))
    return fillRound(suits[hashString(`${b.id}|chat|${i}`) % suits.length], b)
  })
  return { rounds, signOff: SIGN_OFFS[hashString(`${b.id}|chat|end`) % SIGN_OFFS.length] }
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

/** Everything said so far, oldest first. */
export function chatMessages(b: Building, picks: readonly number[] = []): ChatMessage[] {
  const script = chatScript(b)
  const done = usable(picks, script)
  const out: ChatMessage[] = []
  script.rounds.forEach((round, i) => {
    if (i > done.length) return
    out.push({ from: 'them', text: round.ask })
    if (i < done.length) {
      const reply = round.replies[done[i]]
      out.push({ from: 'you', text: reply.text }, { from: 'them', text: reply.answer })
    }
  })
  if (done.length === script.rounds.length) out.push({ from: 'them', text: script.signOff })
  return out
}

/** The replies the player can pick now, or null once the chat is over. */
export function chatReplies(b: Building, picks: readonly number[] = []): string[] | null {
  const script = chatScript(b)
  const round = script.rounds[usable(picks, script).length]
  return round ? round.replies.map((r) => r.text) : null
}

/** The player picks a reply. Null if it isn't one of the replies on offer. */
export function answerChat(log: ChatLog, b: Building, choice: number): ChatLog | null {
  const picks = usable(log[b.id], chatScript(b))
  const offered = chatReplies(b, picks)
  if (!offered || !Number.isInteger(choice) || choice < 0 || choice >= offered.length) return null
  return { ...log, [b.id]: [...picks, choice] }
}
