import { describe, expect, it } from 'vitest'
import raw from '../test/buildings.json'
import { DAY_ENDS, DAYS, FAREWELLS, OPENERS, ROUNDS } from '../data/chatLines'
import { LAND_USES, STATUSES, type Building } from '../data/schema'
import { answerChat, chatMessages, chatReplies, chatScript, fits } from './chat'
import {
  CHAT_DAYS,
  CHAT_REPLIES,
  CHAT_ROUNDS,
  CHATS_KEY,
  ROUNDS_PER_DAY,
  chatStatus,
  clearChats,
  loadChats,
  openChat,
  roundsOpen,
  saveChats,
  unreadChats,
  withPick,
  type ChatEntry,
  type ChatLog,
} from './chatLog'
import { memoryStorage } from './storage'

const all = raw as Building[]
const base: Building = { ...all[0], id: 'chat-test', name: 'Test Tower', neighborhood: 'North Park', landUse: 'residential', status: 'proposed', stats: { stories: 5 } }
const with_ = (over: Partial<Building>): Building => ({ ...base, ...over, stats: { ...base.stats, ...over.stats } })

/** The local date `n` days after Monday, Dec 7, 2026. */
const dayAfter = (n: number) => new Date(Date.UTC(2026, 11, 7 + n)).toISOString().slice(0, 10)
const MON = dayAfter(0)
const TUE = dayAfter(1)
const WED = dayAfter(2)

/** A chat with `days` whole days answered (all with reply 0), each finished on its own date. */
const daysIn = (days: number): ChatEntry => ({
  picks: Array(days * ROUNDS_PER_DAY).fill(0),
  finished: Array.from({ length: days }, (_, d) => dayAfter(d)),
  read: days,
})

describe('the chat lines', () => {
  const every = ROUNDS.flat()

  it('make a week: seven days of three rounds, each with three replies', () => {
    expect(DAYS).toHaveLength(CHAT_DAYS)
    for (const day of DAYS) expect(day).toHaveLength(ROUNDS_PER_DAY)
    expect(ROUNDS).toHaveLength(CHAT_ROUNDS)
    for (const round of every) expect(round.replies).toHaveLength(CHAT_REPLIES)
  })

  it('give every reply an answer, and keep a round’s replies different', () => {
    for (const round of every) {
      expect(new Set(round.replies.map((r) => r.text)).size, round.ask).toBe(CHAT_REPLIES)
      for (const r of round.replies) {
        expect(r.text.trim()).not.toBe('')
        expect(r.answer.trim()).not.toBe('')
      }
    }
  })

  it('have a goodnight for each day but the last, and goodbyes for the end of the week', () => {
    expect(DAY_ENDS).toHaveLength(CHAT_DAYS - 1)
    for (const versions of DAY_ENDS) expect(versions.length).toBeGreaterThanOrEqual(2)
    expect(FAREWELLS.length).toBeGreaterThanOrEqual(2)
  })

  it('stay short: asks and answers fit a chat bubble, replies fit a button', () => {
    for (const round of every) {
      expect(round.ask.length, round.ask).toBeLessThanOrEqual(120)
      for (const r of round.replies) {
        expect(r.text.length, r.text).toBeLessThanOrEqual(40)
        expect(r.answer.length, r.answer).toBeLessThanOrEqual(120)
      }
    }
    for (const line of [...DAY_ENDS.flat(), ...FAREWELLS]) expect(line.length, line).toBeLessThanOrEqual(120)
  })

  it('fill in nothing but the neighborhood, and nothing at all in a reply button', () => {
    const text = [...every.flatMap((r) => [r.ask, ...r.replies.map((x) => x.answer)]), ...DAY_ENDS.flat(), ...FAREWELLS].join('\n')
    expect(text.match(/\{[^}]*\}/g)?.filter((p) => p !== '{neighborhood}') ?? []).toEqual([])
    for (const round of every) for (const r of round.replies) expect(r.text).not.toMatch(/[{}]/)
  })

  it('never repeat an ask', () => {
    const asks = every.map((r) => r.ask)
    expect(asks.filter((a, i) => asks.indexOf(a) !== i)).toEqual([])
  })

  it('have, for every round, at least two versions that suit any building, and three in all', () => {
    ROUNDS.forEach((versions, i) => {
      expect(versions.filter((v) => !v.need).length, `round ${i + 1}`).toBeGreaterThanOrEqual(2)
      expect(versions.length, `round ${i + 1}`).toBeGreaterThanOrEqual(3)
    })
  })
})

describe('which lines a building uses', () => {
  it('only uses a version whose trait the building really has', () => {
    const statsList = [
      { stories: 1 },
      { stories: 30, homes: 400, affordableHomes: 40, parkingSpaces: 20 },
      { stories: 8, homes: 100, parkingSpaces: 300 },
    ]
    for (const landUse of LAND_USES) {
      for (const status of STATUSES) {
        for (const stats of statsList) {
          for (let n = 0; n < 6; n++) {
            const b = with_({ id: `b-${landUse}-${status}-${stats.stories}-${n}`, landUse, status, stats })
            const script = chatScript(b)
            expect(script.rounds).toHaveLength(CHAT_ROUNDS)
            expect(script.dayEnds).toHaveLength(CHAT_DAYS - 1)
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
    expect(fits({ landUses: ['commercial', 'civic'] }, with_({ landUse: 'residential' }))).toBe(false)
    expect(fits({ landUses: ['commercial', 'civic'] }, with_({ landUse: 'civic' }))).toBe(true)
    expect(fits({ notLandUses: ['park'] }, with_({ landUse: 'park' }))).toBe(false)
    expect(fits({ extra: 'lots-of-homes' }, with_({ stats: { stories: 5, homes: 40 } }))).toBe(false)
    expect(fits({ extra: 'lots-of-homes' }, with_({ stats: { stories: 5, homes: 400 } }))).toBe(true)
    expect(fits({ height: 'high' }, with_({ stats: { stories: 5 } }))).toBe(false)
    expect(fits({ height: 'high' }, with_({ stats: { stories: 40 } }))).toBe(true)
    expect(fits({ height: 'high', statuses: ['complete'] }, with_({ status: 'proposed', stats: { stories: 40 } }))).toBe(false)
    expect(fits(undefined, base)).toBe(true)
  })

  it('always says the same thing', () => {
    expect(chatScript(base)).toEqual(chatScript({ ...base }))
  })

  it('differs from building to building', () => {
    const weeks = new Set(Array.from({ length: 30 }, (_, n) => chatScript(with_({ id: `vary-${n}` })).rounds.map((r) => r.ask).join('|')))
    expect(weeks.size).toBe(30)
  })

  it('fills in the neighborhood', () => {
    expect(OPENERS.some((v) => v.ask.includes('{neighborhood}'))).toBe(true)
    for (let n = 0; n < 40; n++) {
      const b = with_({ id: `hood-${n}` })
      for (const m of chatMessages(b, daysIn(CHAT_DAYS), dayAfter(CHAT_DAYS))) expect(m.text).not.toContain('{neighborhood}')
    }
  })
})

describe('a conversation', () => {
  it('opens on day 1 with the building’s first message and three replies', () => {
    const { rounds } = chatScript(base)
    expect(chatMessages(base, undefined, MON)).toEqual([
      { from: 'day', text: 'Day 1' },
      { from: 'them', text: rounds[0].ask },
    ])
    expect(chatReplies(base, undefined, MON)).toEqual(rounds[0].replies.map((r) => r.text))
  })

  it('tells each round back: the ask, your reply, the answer, then the next ask', () => {
    const { rounds } = chatScript(base)
    expect(chatMessages(base, withPick(undefined, 1, MON), MON)).toEqual([
      { from: 'day', text: 'Day 1' },
      { from: 'them', text: rounds[0].ask },
      { from: 'you', text: rounds[0].replies[1].text },
      { from: 'them', text: rounds[0].replies[1].answer },
      { from: 'them', text: rounds[1].ask },
    ])
  })

  it('ends the day after three rounds with a goodnight, and opens the next day tomorrow', () => {
    const { rounds, dayEnds } = chatScript(base)
    let entry: ChatEntry | undefined
    for (const choice of [1, 2, 0]) entry = withPick(entry, choice, MON)
    expect(entry).toEqual({ picks: [1, 2, 0], finished: [MON], read: 1 })
    const said = chatMessages(base, entry, MON)
    expect(said).toHaveLength(1 + ROUNDS_PER_DAY * 3 + 1)
    expect(said.at(-1)).toEqual({ from: 'them', text: dayEnds[0] })
    expect(chatReplies(base, entry, MON)).toBeNull()
    expect(chatStatus({ [base.id]: entry! }, base.id, MON)).toBe('waiting')

    const next = chatMessages(base, entry, TUE)
    expect(next.slice(0, said.length)).toEqual(said)
    expect(next.slice(said.length)).toEqual([
      { from: 'day', text: 'Day 2' },
      { from: 'them', text: rounds[3].ask },
    ])
    expect(chatReplies(base, entry, TUE)).toEqual(rounds[3].replies.map((r) => r.text))
    expect(chatStatus({ [base.id]: entry! }, base.id, TUE)).toBe('new')
  })

  it('opens one new day at a time, however long the player was away', () => {
    const entry = daysIn(1)
    expect(roundsOpen(entry, dayAfter(30))).toBe(2 * ROUNDS_PER_DAY)
    expect(chatMessages(base, entry, dayAfter(30)).filter((m) => m.from === 'day').map((m) => m.text)).toEqual(['Day 1', 'Day 2'])
  })

  it('keeps a day open past midnight until its three rounds are done', () => {
    const entry = withPick(daysIn(1), 0, TUE)
    expect(chatReplies(base, entry, WED)).not.toBeNull()
    expect(roundsOpen(entry, WED)).toBe(2 * ROUNDS_PER_DAY)
  })

  it('lasts a week, three rounds a day, then says goodbye', () => {
    const { farewell } = chatScript(base)
    let log: ChatLog = {}
    for (let day = 0; day < CHAT_DAYS; day++) {
      const today = dayAfter(day)
      expect(chatStatus(log, base.id, today), `day ${day + 1}`).toBe('new')
      log = openChat(log, base.id, today)
      expect(chatStatus(log, base.id, today)).toBe('open')
      for (let round = 0; round < ROUNDS_PER_DAY; round++) log = answerChat(log, base, round % CHAT_REPLIES, today)!
      expect(answerChat(log, base, 0, today), `a fourth round on day ${day + 1}`).toBeNull()
    }
    const entry = log[base.id]
    expect(entry.picks).toHaveLength(CHAT_ROUNDS)
    expect(entry.finished).toHaveLength(CHAT_DAYS)
    expect(chatStatus(log, base.id, dayAfter(CHAT_DAYS))).toBe('over')
    expect(chatReplies(base, entry, dayAfter(CHAT_DAYS))).toBeNull()
    const said = chatMessages(base, entry, dayAfter(CHAT_DAYS))
    expect(said.at(-1)).toEqual({ from: 'them', text: farewell })
    expect(said.filter((m) => m.from === 'day')).toHaveLength(CHAT_DAYS)
    // A heading a day, three messages a round, and a goodnight (or goodbye) a day.
    expect(said).toHaveLength(CHAT_DAYS + CHAT_ROUNDS * 3 + CHAT_DAYS)
  })

  it('ignores picks that make no sense', () => {
    const at = (picks: number[]) => chatMessages(base, { picks, finished: [], read: 1 }, MON)
    expect(at([7, 1])).toEqual(at([]))
    expect(at([1, 1.5])).toEqual(at([1]))
  })
})

describe('the chat log', () => {
  it('marks the day read when the chat is opened, and keeps what was said', () => {
    expect(chatStatus({}, base.id, MON)).toBe('new')
    const opened = openChat({}, base.id, MON)
    expect(opened).toEqual({ [base.id]: { picks: [], finished: [], read: 1 } })
    expect(chatStatus(opened, base.id, MON)).toBe('open')
    const going = { [base.id]: { picks: [2], finished: [], read: 1 } }
    expect(openChat(going, base.id, MON)).toBe(going)
  })

  it('changes nothing when a chat that waits for tomorrow is opened', () => {
    const log = { [base.id]: daysIn(1) }
    expect(chatStatus(log, base.id, MON)).toBe('waiting')
    expect(openChat(log, base.id, MON)).toBe(log)
  })

  it('refuses a reply that isn’t on offer', () => {
    expect(answerChat({}, base, 3, MON)).toBeNull()
    expect(answerChat({}, base, -1, MON)).toBeNull()
    expect(answerChat({}, base, 0.5, MON)).toBeNull()
    expect(answerChat({}, base, 0, MON)).toEqual({ [base.id]: { picks: [0], finished: [], read: 1 } })
  })

  it('counts the matches with a day’s first message unread', () => {
    const log: ChatLog = { opened: { picks: [], finished: [], read: 1 }, waiting: daysIn(1), done: daysIn(CHAT_DAYS) }
    const ids = ['opened', 'waiting', 'done', 'never-opened']
    expect(unreadChats(log, ids, MON)).toEqual(new Set(['never-opened']))
    expect(unreadChats(log, ids, TUE)).toEqual(new Set(['waiting', 'never-opened']))
  })
})

describe('saving chats', () => {
  it('saves and loads them', () => {
    const kv = memoryStorage()
    const log: ChatLog = { a: { picks: [0, 2], finished: [], read: 1 }, b: daysIn(2) }
    saveChats(kv, log)
    expect(loadChats(kv)).toEqual(log)
    clearChats(kv)
    expect(loadChats(kv)).toEqual({})
  })

  it('carries over chats saved before chats lasted a week', () => {
    const log = loadChats(memoryStorage({ [CHATS_KEY]: JSON.stringify({ a: [0, 1], b: [2, 0, 1], c: [] }) }))
    expect(log).toEqual({
      a: { picks: [0, 1], finished: [], read: 1 },
      b: { picks: [2, 0, 1], finished: ['2000-01-01'], read: 1 },
      c: { picks: [], finished: [], read: 1 },
    })
    // A chat that was over has day 2 waiting to be read; one under way carries on.
    expect(chatStatus(log, 'b', MON)).toBe('new')
    expect(chatStatus(log, 'a', MON)).toBe('open')
  })

  it('keeps only entries that make sense', () => {
    const saved = {
      ok: { picks: [0, 1, 2], finished: [MON], read: 1 },
      oldOk: [1],
      text: 'x',
      badPick: { picks: [5], finished: [], read: 1 },
      tooMany: { picks: Array(CHAT_ROUNDS + 1).fill(0), finished: [], read: 1 },
      oldTooMany: [0, 0, 0, 0],
      noDate: { picks: [0, 1, 2], finished: [], read: 1 },
      extraDate: { picks: [0], finished: [MON], read: 1 },
      badDate: { picks: [0, 1, 2], finished: ['Monday'], read: 1 },
      badRead: { picks: [], finished: [], read: 9 },
      fracRead: { picks: [], finished: [], read: 0.5 },
    }
    expect(Object.keys(loadChats(memoryStorage({ [CHATS_KEY]: JSON.stringify(saved) }))).sort()).toEqual(['ok', 'oldOk'])
    expect(loadChats(memoryStorage({ [CHATS_KEY]: 'not json' }))).toEqual({})
    expect(loadChats(memoryStorage({ [CHATS_KEY]: '[1,2]' }))).toEqual({})
  })
})
