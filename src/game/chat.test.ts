import { describe, expect, it } from 'vitest'
import raw from '../test/buildings.json'
import { CLOSERS, GETTING_TO_KNOW, OPENERS, ROUNDS, SIGN_OFFS, type ChatRound } from '../data/chatLines'
import { LAND_USES, STATUSES, type Building } from '../data/schema'
import { answerChat, chatMessages, chatReplies, chatScript, fits } from './chat'
import { CHAT_REPLIES, CHAT_ROUNDS, CHATS_KEY, chatStatus, clearChats, loadChats, openChat, saveChats, unreadChats } from './chatLog'
import { memoryStorage } from './storage'

const all = raw as Building[]
const base: Building = { ...all[0], id: 'chat-test', name: 'Test Tower', neighborhood: 'North Park', landUse: 'residential', status: 'proposed', stats: { stories: 5 } }
const with_ = (over: Partial<Building>): Building => ({ ...base, ...over, stats: { ...base.stats, ...over.stats } })

describe('the chat lines', () => {
  const every = ROUNDS.flat()

  it('match the counts the saved chats are checked against', () => {
    expect(ROUNDS).toHaveLength(CHAT_ROUNDS)
    for (const round of ROUNDS.flat()) expect(round.replies).toHaveLength(CHAT_REPLIES)
  })

  it('give every round three replies, each with an answer', () => {
    for (const round of every) {
      expect(round.replies).toHaveLength(3)
      for (const r of round.replies) {
        expect(r.text.trim()).not.toBe('')
        expect(r.answer.trim()).not.toBe('')
      }
    }
  })

  it('stay short: asks and answers fit a chat bubble, replies fit a button', () => {
    for (const round of every) {
      expect(round.ask.length, round.ask).toBeLessThanOrEqual(120)
      for (const r of round.replies) {
        expect(r.text.length, r.text).toBeLessThanOrEqual(40)
        expect(r.answer.length, r.answer).toBeLessThanOrEqual(120)
      }
    }
    for (const line of SIGN_OFFS) expect(line.length).toBeLessThanOrEqual(120)
  })

  it('fill in nothing but the neighborhood', () => {
    const text = [...every.flatMap((r) => [r.ask, ...r.replies.flatMap((x) => [x.text, x.answer])]), ...SIGN_OFFS].join('\n')
    expect(text.match(/\{[^}]*\}/g)?.filter((p) => p !== '{neighborhood}') ?? []).toEqual([])
  })

  it('have a version of every round that suits any building', () => {
    for (const versions of [OPENERS, GETTING_TO_KNOW, CLOSERS]) {
      expect(versions.some((v: ChatRound) => !v.need)).toBe(true)
    }
  })
})

describe('which lines a building uses', () => {
  it('only uses a version whose trait the building really has', () => {
    for (const landUse of LAND_USES) {
      for (const status of STATUSES) {
        for (const stats of [{ stories: 1 }, { stories: 30, homes: 400, affordableHomes: 40 }]) {
          for (let n = 0; n < 12; n++) {
            const b = with_({ id: `b-${landUse}-${status}-${stats.stories}-${n}`, landUse, status, stats })
            const script = chatScript(b)
            expect(script.rounds).toHaveLength(3)
            ROUNDS.forEach((versions, i) => {
              const used = versions.find((v) => v.ask.replaceAll('{neighborhood}', b.neighborhood) === script.rounds[i].ask)
              expect(used, `round ${i + 1} of ${b.id}`).toBeDefined()
              expect(fits(used!.need, b)).toBe(true)
            })
          }
        }
      }
    }
  })

  it('checks each kind of trait', () => {
    expect(fits({ statuses: ['proposed'] }, with_({ status: 'complete' }))).toBe(false)
    expect(fits({ statuses: ['proposed'] }, with_({ status: 'proposed' }))).toBe(true)
    expect(fits({ notLandUses: ['park'] }, with_({ landUse: 'park' }))).toBe(false)
    expect(fits({ extra: 'lots-of-homes' }, with_({ stats: { stories: 5, homes: 40 } }))).toBe(false)
    expect(fits({ extra: 'lots-of-homes' }, with_({ stats: { stories: 5, homes: 400 } }))).toBe(true)
    expect(fits({ height: 'high' }, with_({ stats: { stories: 5 } }))).toBe(false)
    expect(fits({ height: 'high' }, with_({ stats: { stories: 40 } }))).toBe(true)
    expect(fits(undefined, base)).toBe(true)
  })

  it('always says the same thing', () => {
    expect(chatScript(base)).toEqual(chatScript({ ...base }))
  })

  it('fills in the neighborhood', () => {
    const asks = OPENERS.map((v) => v.ask)
    expect(asks.some((a) => a.includes('{neighborhood}'))).toBe(true)
    for (let n = 0; n < 40; n++) {
      const b = with_({ id: `hood-${n}` })
      for (const m of chatMessages(b, [0, 0, 0])) expect(m.text).not.toContain('{neighborhood}')
    }
  })
})

describe('a conversation', () => {
  it('opens with the building’s first message and three replies', () => {
    expect(chatMessages(base)).toEqual([{ from: 'them', text: chatScript(base).rounds[0].ask }])
    expect(chatReplies(base)).toEqual(chatScript(base).rounds[0].replies.map((r) => r.text))
  })

  it('tells each round back: the ask, your reply, the answer, then the next ask', () => {
    const { rounds, signOff } = chatScript(base)
    expect(chatMessages(base, [1])).toEqual([
      { from: 'them', text: rounds[0].ask },
      { from: 'you', text: rounds[0].replies[1].text },
      { from: 'them', text: rounds[0].replies[1].answer },
      { from: 'them', text: rounds[1].ask },
    ])
    const over = chatMessages(base, [1, 2, 0])
    expect(over).toHaveLength(3 * 3 + 1)
    expect(over.at(-1)).toEqual({ from: 'them', text: signOff })
    expect(chatReplies(base, [1, 2, 0])).toBeNull()
  })

  it('ignores picks that make no sense', () => {
    expect(chatMessages(base, [7, 1])).toEqual(chatMessages(base))
    expect(chatMessages(base, [1, 1.5])).toEqual(chatMessages(base, [1]))
    expect(chatMessages(base, [0, 0, 0, 0])).toEqual(chatMessages(base, [0, 0, 0]))
  })
})

describe('the chat log', () => {
  it('marks a chat read when it is opened, and keeps what was said', () => {
    expect(chatStatus({}, base.id)).toBe('new')
    const opened = openChat({}, base.id)
    expect(opened).toEqual({ [base.id]: [] })
    expect(chatStatus(opened, base.id)).toBe('open')
    const going = { [base.id]: [2] }
    expect(openChat(going, base.id)).toBe(going)
  })

  it('takes one of the replies on offer, round by round, until the chat is over', () => {
    let log = openChat({}, base.id)
    for (const choice of [2, 0, 1]) log = answerChat(log, base, choice)!
    expect(log[base.id]).toEqual([2, 0, 1])
    expect(chatStatus(log, base.id)).toBe('over')
    expect(answerChat(log, base, 0)).toBeNull()
  })

  it('refuses a reply that isn’t on offer', () => {
    expect(answerChat({}, base, 3)).toBeNull()
    expect(answerChat({}, base, -1)).toBeNull()
    expect(answerChat({}, base, 0.5)).toBeNull()
    expect(answerChat({}, base, 0)).toEqual({ [base.id]: [0] })
  })

  it('counts the matches whose first message is unread', () => {
    expect(unreadChats({ a: [], b: [1] }, ['a', 'b', 'c'])).toEqual(new Set(['c']))
  })
})

describe('saving chats', () => {
  it('saves and loads them', () => {
    const kv = memoryStorage()
    saveChats(kv, { a: [0, 2], b: [] })
    expect(loadChats(kv)).toEqual({ a: [0, 2], b: [] })
    clearChats(kv)
    expect(loadChats(kv)).toEqual({})
  })

  it('keeps only entries that make sense', () => {
    const kv = memoryStorage({ [CHATS_KEY]: JSON.stringify({ a: [0, 1], b: 'x', c: [5], d: [0, 0, 0, 0], e: [1.5], f: [] }) })
    expect(loadChats(kv)).toEqual({ a: [0, 1], f: [] })
    expect(loadChats(memoryStorage({ [CHATS_KEY]: 'not json' }))).toEqual({})
    expect(loadChats(memoryStorage({ [CHATS_KEY]: '[1,2]' }))).toEqual({})
  })
})
