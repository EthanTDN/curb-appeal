import { describe, expect, it } from 'vitest'
import raw from '../data/buildings.json'
import type { Building } from '../data/schema'
import { DAILY_SWIPES, deck, newState, swipe, swipesLeft, type GameState } from './game'
import { laterStreak, mergeMatches, mergeProgress } from './merge'

const buildings = raw as Building[]
const many = Array.from({ length: 20 }, (_, i) => ({ ...buildings[0], id: `b-${String(i).padStart(2, '0')}` }))
const at = (s: string) => new Date(s)
const today = at('2026-12-12T12:00:00')

function play(ids: number[], when: Date, rand = () => 0.999, start = newState(when)): GameState {
  let s = start
  for (const i of ids) {
    const r = swipe(s, many[i], 'approve', when, rand)
    if (!r.ok) throw new Error(r.error)
    s = r.state
  }
  return s
}

describe('mergeProgress', () => {
  it('keeps one copy of a building matched on both devices, with the earlier date', () => {
    const phone = play([1], at('2026-12-12T08:00:00'), () => 0)
    const laptop = play([1], at('2026-12-12T11:00:00'), () => 0)
    const m = mergeProgress(laptop, phone, today)
    expect(m.matches).toEqual([{ id: 'b-01', at: at('2026-12-12T08:00:00').toISOString() }])
  })

  it('keeps every match from both devices, oldest first', () => {
    const phone = play([2], at('2026-12-10T09:00:00'), () => 0)
    const laptop = play([3], at('2026-12-11T09:00:00'), () => 0)
    expect(mergeProgress(phone, laptop, today).matches.map((m) => m.id)).toEqual(['b-02', 'b-03'])
  })

  it('caps today at the daily limit when two devices together swiped more', () => {
    const phone = play([0, 1, 2, 3, 4, 5, 6], today)
    const laptop = play([4, 5, 6, 7, 8, 9, 10, 11], today)
    const m = mergeProgress(phone, laptop, today)
    expect(m.swipesToday).toBe(DAILY_SWIPES)
    expect(m.seenToday).toHaveLength(DAILY_SWIPES)
    expect(swipesLeft(m, today)).toBe(0)
  })

  it('combines today’s swipes so neither device shows those buildings again', () => {
    const phone = play([0, 1], today)
    const laptop = play([1, 2], today)
    const m = mergeProgress(phone, laptop, today)
    expect(m.swipesToday).toBe(3)
    const ids = deck(m, many, today).map((b) => b.id)
    expect(ids).not.toContain('b-00')
    expect(ids).not.toContain('b-02')
    expect(ids).toHaveLength(many.length - 3)
  })

  it('drops swipes from earlier days', () => {
    const old = play([0, 1, 2], at('2026-12-11T20:00:00'))
    const fresh = play([5], today)
    const m = mergeProgress(old, fresh, today)
    expect(m.day).toBe('2026-12-12')
    expect(m.seenToday).toEqual(['b-05'])
    expect(m.swipesToday).toBe(1)
  })

  it('takes the larger all-time totals instead of adding them', () => {
    const a = { ...newState(today), totals: { approved: 40, denied: 3 } }
    const b = { ...newState(today), totals: { approved: 12, denied: 9 } }
    expect(mergeProgress(a, b, today).totals).toEqual({ approved: 40, denied: 9 })
  })

  it('keeps the streak from the most recent swipe', () => {
    expect(laterStreak({ count: 9, lastDay: '2026-12-10' }, { count: 2, lastDay: '2026-12-12' })).toEqual({ count: 2, lastDay: '2026-12-12' })
    expect(laterStreak({ count: 3, lastDay: '2026-12-12' }, { count: 5, lastDay: '2026-12-12' })).toEqual({ count: 5, lastDay: '2026-12-12' })
    expect(laterStreak(undefined, { count: 1, lastDay: '2026-12-12' })).toEqual({ count: 1, lastDay: '2026-12-12' })
    expect(mergeProgress(newState(today), newState(today), today)).not.toHaveProperty('streak')
  })

  it('gives the same answer in either order, and merging again changes nothing', () => {
    const phone = play([0, 3, 4], at('2026-12-12T07:00:00'), () => 0, play([9], at('2026-12-11T07:00:00'), () => 0))
    const laptop = play([1, 3, 6, 7], at('2026-12-12T10:00:00'), () => 0.3)
    const ab = mergeProgress(phone, laptop, today)
    expect(mergeProgress(laptop, phone, today)).toEqual(ab)
    expect(mergeProgress(ab, laptop, today)).toEqual(ab)
    expect(mergeProgress(phone, ab, today)).toEqual(ab)
    expect(mergeProgress(ab, ab, today)).toEqual(ab)
  })

  it('handles matches saved with different timestamp formats', () => {
    const m = mergeMatches([{ id: 'x', at: '2026-12-12T08:00:00.000Z' }], [{ id: 'x', at: '2026-12-12T07:00:00Z' }])
    expect(m).toEqual([{ id: 'x', at: '2026-12-12T07:00:00Z' }])
  })
})
