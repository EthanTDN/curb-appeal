// Checks on the chat lines themselves: shape, length, variety, and that every `need` names a real
// trait. How rounds are picked for a building is tested in src/game/chat.test.ts.
import { describe, expect, it } from 'vitest'
import { TRAITS } from '../game/chemistry'
import { EXTRAS, HEIGHTS } from '../game/profile'
import { DAYS, ROUNDS, type ChatRound } from './chatLines'
import { LAND_USES, STATUSES } from './schema'

// The longest of each kind among the lines written before December 2026, measured on the raw text
// (with `{neighborhood}` unfilled). New lines stay within them so they fit the bubbles and buttons.
const MAX_ASK = 98
const MAX_REPLY = 35
const MAX_ANSWER = 83

/** Each round of days 2 to 7 has at least this many versions that suit any building. */
const MIN_GENERIC = 5
/** Day 1's rounds have at least these, in order (its first round leans on trait versions). */
const MIN_GENERIC_DAY_ONE = [4, 5, 5]

const NEED_KEYS = ['statuses', 'landUses', 'notLandUses', 'extra', 'height']

const label = (day: number, round: number, v?: ChatRound) => `day ${day + 1}, round ${round + 1}${v ? `: ${v.ask}` : ''}`

describe('every chat round', () => {
  it('is complete: a line from the building, three different replies, an answer for each', () => {
    DAYS.forEach((rounds, d) =>
      rounds.forEach((versions, r) => {
        expect(versions.length, label(d, r)).toBeGreaterThan(0)
        for (const v of versions) {
          expect(v.ask.trim(), label(d, r, v)).not.toBe('')
          expect(v.replies, label(d, r, v)).toHaveLength(3)
          for (const reply of v.replies) {
            expect(reply.text.trim(), label(d, r, v)).not.toBe('')
            expect(reply.answer.trim(), label(d, r, v)).not.toBe('')
          }
          expect(new Set(v.replies.map((x) => x.text)).size, label(d, r, v)).toBe(3)
          expect(new Set(v.replies.map((x) => x.answer)).size, label(d, r, v)).toBe(3)
        }
      }),
    )
  })

  it('fits the chat bubbles and reply buttons', () => {
    for (const v of ROUNDS.flat()) {
      expect(v.ask.length, v.ask).toBeLessThanOrEqual(MAX_ASK)
      for (const reply of v.replies) {
        expect(reply.text.length, reply.text).toBeLessThanOrEqual(MAX_REPLY)
        expect(reply.answer.length, reply.answer).toBeLessThanOrEqual(MAX_ANSWER)
      }
    }
  })

  it('has versions that differ from each other', () => {
    DAYS.forEach((rounds, d) =>
      rounds.forEach((versions, r) => {
        const asks = versions.map((v) => v.ask)
        expect(asks.filter((a, i) => asks.indexOf(a) !== i), label(d, r)).toEqual([])
        const answers = versions.flatMap((v) => v.replies.map((x) => x.answer))
        expect(answers.filter((a, i) => answers.indexOf(a) !== i), label(d, r)).toEqual([])
      }),
    )
  })

  it('only needs traits a building can really have', () => {
    const traits: readonly string[] = TRAITS
    for (const v of ROUNDS.flat()) {
      if (!v.need) continue
      const { statuses, landUses, notLandUses, extra, height } = v.need
      expect(Object.keys(v.need).filter((k) => !NEED_KEYS.includes(k)), v.ask).toEqual([])
      expect(Object.keys(v.need).length, v.ask).toBeGreaterThan(0)
      for (const s of statuses ?? []) expect(STATUSES, v.ask).toContain(s)
      for (const l of [...(landUses ?? []), ...(notLandUses ?? [])]) expect(LAND_USES, v.ask).toContain(l)
      if (extra !== undefined) expect(EXTRAS, v.ask).toContain(extra)
      if (height !== undefined) expect(HEIGHTS, v.ask).toContain(height)
      for (const t of [...(statuses ?? []), ...(landUses ?? []), ...(extra ? [extra] : []), ...(height ? [height] : [])]) expect(traits, v.ask).toContain(t)
    }
  })

  it('has enough versions that suit any building, so repeat players see variety', () => {
    DAYS.forEach((rounds, d) =>
      rounds.forEach((versions, r) => {
        const min = d === 0 ? MIN_GENERIC_DAY_ONE[r] : MIN_GENERIC
        expect(versions.filter((v) => !v.need).length, label(d, r)).toBeGreaterThanOrEqual(min)
      }),
    )
  })
})
