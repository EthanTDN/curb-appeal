import { describe, expect, it } from 'vitest'
import raw from '../data/buildings.json'
import type { Building } from '../data/schema'
import {
  DAILY_SWIPES, currentStreak, dayKey, deck, extendStreak, formatCountdown, msUntilReset, newState, previousDay, rollover,
  streakDoneToday, swipe, swipesLeft, type GameState,
} from './game'
import { seededRandom } from './random'

const buildings = raw as Building[]
const at = (s: string) => new Date(s) // local time, no Z
const morning = at('2026-12-12T09:00:00')
const always = () => 0 // rand() < any chance: always a match
const never = () => 0.999

function must(r: ReturnType<typeof swipe>): GameState {
  if (!r.ok) throw new Error(r.error)
  return r.state
}

describe('daily limit', () => {
  it('starts with the full allowance', () => {
    expect(swipesLeft(newState(morning), morning)).toBe(DAILY_SWIPES)
  })

  it('counts down with each swipe and refuses past the limit', () => {
    let s = newState(morning)
    const many = [...buildings, ...buildings].map((b, i) => ({ ...b, id: `${b.id}-${i}` }))
    for (let i = 0; i < DAILY_SWIPES; i++) s = must(swipe(s, many[i], 'deny', morning))
    expect(swipesLeft(s, morning)).toBe(0)
    expect(swipe(s, many[DAILY_SWIPES], 'deny', morning)).toEqual({ ok: false, error: 'no-swipes-left' })
  })

  it('resets at local midnight, but keeps matches', () => {
    let s = must(swipe(newState(morning), buildings[0], 'approve', morning, always))
    expect(rollover(s, at('2026-12-12T23:59:59')).swipesToday).toBe(1)
    s = rollover(s, at('2026-12-13T00:00:01'))
    expect(s.swipesToday).toBe(0)
    expect(s.seenToday).toEqual([])
    expect(s.matches).toHaveLength(1)
  })

  it('uses the local date', () => {
    expect(dayKey(at('2026-12-12T23:30:00'))).toBe('2026-12-12')
  })
})

describe('deck', () => {
  it('never shows a building twice in a day', () => {
    let s = newState(morning)
    const first = deck(s, buildings, morning)[0]
    s = must(swipe(s, first, 'deny', morning))
    expect(deck(s, buildings, morning).map((b) => b.id)).not.toContain(first.id)
    expect(swipe(s, first, 'approve', morning)).toEqual({ ok: false, error: 'already-seen' })
  })

  it('brings denied buildings back on a later day, but never matched ones', () => {
    let s = newState(morning)
    s = must(swipe(s, buildings[0], 'deny', morning))
    s = must(swipe(s, buildings[1], 'approve', morning, always))
    const tomorrow = deck(s, buildings, at('2026-12-13T09:00:00')).map((b) => b.id)
    expect(tomorrow).toContain(buildings[0].id)
    expect(tomorrow).not.toContain(buildings[1].id)
  })

  it('keeps the same order all day and changes it day to day', () => {
    const s = newState(morning)
    const a = deck(s, buildings, morning).map((b) => b.id)
    expect(deck(s, buildings, at('2026-12-12T20:00:00')).map((b) => b.id)).toEqual(a)
    const days = ['13', '14', '15', '16'].map((d) => deck(s, buildings, at(`2026-12-${d}T09:00:00`)).map((b) => b.id).join())
    expect(days.some((d) => d !== a.join())).toBe(true)
  })
})

describe('matching', () => {
  it('denying never matches', () => {
    const r = swipe(newState(morning), buildings[0], 'deny', morning, always)
    expect(r.ok && r.matched).toBe(false)
  })

  it('approving matches when the roll is under the rarity chance', () => {
    const yes = swipe(newState(morning), buildings[0], 'approve', morning, always)
    const no = swipe(newState(morning), buildings[0], 'approve', morning, never)
    expect(yes.ok && yes.matched).toBe(true)
    expect(no.ok && no.matched).toBe(false)
    expect(yes.ok && yes.state.matches[0].id).toBe(buildings[0].id)
  })

  it('rarer buildings match less often (seeded)', () => {
    const rate = (rarity: Building['rarity']) => {
      const rand = seededRandom(42)
      let wins = 0
      for (let i = 0; i < 2000; i++) {
        const r = swipe(newState(morning), { ...buildings[0], rarity }, 'approve', morning, rand)
        if (r.ok && r.matched) wins++
      }
      return wins / 2000
    }
    expect(rate('common')).toBeGreaterThan(rate('rare'))
    expect(rate('rare')).toBeGreaterThan(rate('landmark'))
    expect(rate('common')).toBeCloseTo(0.6, 1)
  })

  it('counts approvals and denials', () => {
    let s = must(swipe(newState(morning), buildings[0], 'approve', morning, never))
    s = must(swipe(s, buildings[1], 'deny', morning))
    expect(s.totals).toEqual({ approved: 1, denied: 1 })
  })
})

describe('countdown', () => {
  it('measures time to local midnight', () => {
    expect(msUntilReset(at('2026-12-12T22:30:00'))).toBe(90 * 60 * 1000)
    expect(formatCountdown(90 * 60 * 1000)).toBe('1h 30m')
    expect(formatCountdown(59 * 1000)).toBe('1m')
  })
})

describe('daily streak', () => {
  const swipeOn = (s: GameState, when: string, i: number) => must(swipe(s, { ...buildings[0], id: `b-${i}` }, 'deny', at(when)))

  it('starts at 0 and becomes 1 after the first swipe', () => {
    const s0 = newState(morning)
    expect(currentStreak(s0, morning)).toBe(0)
    const s1 = swipeOn(s0, '2026-12-12T09:00:00', 1)
    expect(currentStreak(s1, morning)).toBe(1)
    expect(streakDoneToday(s1, morning)).toBe(true)
  })

  it('counts a day only once, however many swipes', () => {
    let s = newState(morning)
    for (let i = 0; i < 5; i++) s = swipeOn(s, '2026-12-12T10:00:00', i)
    expect(s.streak).toEqual({ count: 1, lastDay: '2026-12-12' })
  })

  it('grows on consecutive days, including swipes either side of midnight', () => {
    let s = swipeOn(newState(morning), '2026-12-12T23:59:00', 1)
    s = swipeOn(s, '2026-12-13T00:01:00', 2)
    expect(currentStreak(s, at('2026-12-13T00:02:00'))).toBe(2)
    s = swipeOn(s, '2026-12-14T20:00:00', 3)
    expect(s.streak).toEqual({ count: 3, lastDay: '2026-12-14' })
  })

  it('stays alive all of the next day, then drops to 0 after a skipped day', () => {
    const s = swipeOn(newState(morning), '2026-12-12T09:00:00', 1)
    expect(currentStreak(s, at('2026-12-13T23:59:59'))).toBe(1)
    expect(streakDoneToday(s, at('2026-12-13T12:00:00'))).toBe(false)
    expect(currentStreak(s, at('2026-12-14T00:00:01'))).toBe(0)
  })

  it('starts over at 1 when swiping after a skipped day', () => {
    let s = swipeOn(newState(morning), '2026-12-11T09:00:00', 1)
    s = swipeOn(s, '2026-12-12T09:00:00', 2)
    expect(s.streak?.count).toBe(2)
    s = swipeOn(s, '2026-12-14T09:00:00', 3)
    expect(s.streak).toEqual({ count: 1, lastDay: '2026-12-14' })
  })

  it('works across month and year ends', () => {
    expect(previousDay('2027-01-01')).toBe('2026-12-31')
    expect(previousDay('2028-03-01')).toBe('2028-02-29')
    expect(extendStreak({ count: 4, lastDay: '2026-12-31' }, '2027-01-01')).toEqual({ count: 5, lastDay: '2027-01-01' })
  })

  it('treats saves from before streaks as no streak', () => {
    const old = { ...newState(morning) }
    delete old.streak
    expect(currentStreak(old, morning)).toBe(0)
    expect(swipeOn(old, '2026-12-12T09:00:00', 1).streak).toEqual({ count: 1, lastDay: '2026-12-12' })
  })
})
