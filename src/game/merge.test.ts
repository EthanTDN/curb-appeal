import { describe, expect, it } from 'vitest'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import { DAILY_APPROVALS, DAILY_SEEN, approvalsLeft, deck, newState, reopened, seenLeft, swipe, undo, undoable, type GameState } from './game'
import { seededRandom } from './random'
import { laterStreak, laterSwipe, mergeLastSeen, mergeMatches, mergeProgress, mergeUndo } from './merge'

const buildings = raw as Building[]
const many = Array.from({ length: 70 }, (_, i) => ({ ...buildings[0], id: `b-${String(i).padStart(2, '0')}` }))
const at = (s: string) => new Date(s)
const today = at('2026-12-12T12:00:00')

function play(ids: number[], when: Date, rand = () => 0.999, start = newState(when), direction: 'approve' | 'deny' = 'approve'): GameState {
  let s = start
  for (const i of ids) {
    const r = swipe(s, many[i], direction, when, rand)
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

  it('caps today’s approvals at the daily limit when two devices together approved more', () => {
    const phone = play([0, 1, 2, 3, 4, 5, 6], today)
    const laptop = play([4, 5, 6, 7, 8, 9, 10, 11], today)
    const m = mergeProgress(phone, laptop, today)
    expect(m.approvedToday).toHaveLength(DAILY_APPROVALS)
    expect(approvalsLeft(m, today)).toBe(0)
    expect(m.seenToday).toHaveLength(12) // every building either device showed
    expect(m.swipesToday).toBe(12)
  })

  it('counts an approval made on both devices once, and denials not at all', () => {
    const phone = play([20, 21], today, undefined, play([0, 1], today), 'deny')
    const laptop = play([22], today, undefined, play([1, 2], today), 'deny')
    const m = mergeProgress(phone, laptop, today)
    expect(m.approvedToday).toEqual(['b-00', 'b-01', 'b-02'])
    expect(approvalsLeft(m, today)).toBe(DAILY_APPROVALS - 3)
    expect(m.seenToday).toHaveLength(6)
  })

  it('caps buildings seen at the daily limit, never dropping an approved one', () => {
    const range = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i)
    const phone = play(range(0, 30), today, undefined, play([60, 61], today), 'deny')
    const laptop = play(range(30, 30), today, undefined, play([62], today), 'deny')
    const m = mergeProgress(phone, laptop, today)
    expect(m.seenToday).toHaveLength(DAILY_SEEN)
    expect(seenLeft(m, today)).toBe(0)
    expect(m.seenToday).toEqual(expect.arrayContaining(['b-60', 'b-61', 'b-62']))
    expect(m.approvedToday).toEqual(['b-60', 'b-61', 'b-62'])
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
    expect(laterStreak({ count: 9, lastDay: '2026-12-10' }, { count: 2, lastDay: '2026-12-12' })).toEqual({ count: 2, lastDay: '2026-12-12', best: 9 })
    expect(laterStreak({ count: 3, lastDay: '2026-12-12' }, { count: 5, lastDay: '2026-12-12' })).toEqual({ count: 5, lastDay: '2026-12-12' })
    expect(laterStreak(undefined, { count: 1, lastDay: '2026-12-12' })).toEqual({ count: 1, lastDay: '2026-12-12' })
    expect(mergeProgress(newState(today), newState(today), today)).not.toHaveProperty('streak')
  })

  it('keeps the most recent day each building was shown, leaving out matched ones', () => {
    const a = { x: '2026-12-10', y: '2026-12-12', gone: '2026-12-01' }
    const b = { x: '2026-12-11', z: '2026-12-09' }
    expect(mergeLastSeen(a, b, [{ id: 'gone', at: '2026-12-02T00:00:00Z' }])).toEqual({ x: '2026-12-11', y: '2026-12-12', z: '2026-12-09' })
    expect(mergeLastSeen(undefined, undefined)).toEqual({})
    const phone = play([0], at('2026-12-11T09:00:00'), undefined, undefined, 'deny')
    const laptop = play([0, 1], today, undefined, undefined, 'deny')
    expect(mergeProgress(phone, laptop, today).lastSeen).toEqual({ 'b-00': '2026-12-12', 'b-01': '2026-12-12' })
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

  it("keeps the longest streak either device has seen, in either order", () => {
    const phone = { count: 1, lastDay: '2026-12-12', best: 6 }
    const laptop = { count: 3, lastDay: '2026-12-11' }
    const both = laterStreak(phone, laptop)
    expect(both).toEqual({ count: 1, lastDay: '2026-12-12', best: 6 })
    expect(laterStreak(laptop, phone)).toEqual(both)
    expect(laterStreak(both, laptop)).toEqual(both)
    // The same streak, written down by one device with its record and one without, merges to one form.
    const a = { count: 3, lastDay: '2026-12-12' }
    const b = { count: 3, lastDay: '2026-12-12', best: 3 }
    expect(laterStreak(a, b)).toEqual(laterStreak(b, a))
    expect(laterStreak(a, b)).toEqual({ count: 3, lastDay: '2026-12-12' })
  })

  it('handles matches saved with different timestamp formats', () => {
    const m = mergeMatches([{ id: 'x', at: '2026-12-12T08:00:00.000Z' }], [{ id: 'x', at: '2026-12-12T07:00:00Z' }])
    expect(m).toEqual([{ id: 'x', at: '2026-12-12T07:00:00Z' }])
  })
})

describe('second thoughts across two devices', () => {
  const t1 = at('2026-12-12T09:00:00')
  const t2 = at('2026-12-12T10:00:00')
  const t3 = at('2026-12-12T11:00:00')
  function undone(s: GameState, when: Date): GameState {
    const r = undo(s, when)
    if (!r.ok) throw new Error(r.error)
    return r.state
  }
  const both = (a: GameState, b: GameState) => {
    const ab = mergeProgress(a, b, today)
    expect(mergeProgress(b, a, today)).toEqual(ab) // either order
    expect(mergeProgress(ab, b, today)).toEqual(ab) // and again
    expect(mergeProgress(ab, a, today)).toEqual(ab)
    return ab
  }

  it('a denial made on the phone can be undone on the laptop', () => {
    const phone = play([1, 2], t1, undefined, undefined, 'deny')
    const laptop = both(newState(t1), phone)
    expect(undoable(laptop, t2)).toBe('b-02')
    expect(reopened(undone(laptop, t2), t2)).toBe('b-02')
  })

  it('the undo is one a day for the player, not one per device', () => {
    const phone = play([1, 2], t1, undefined, undefined, 'deny')
    const used = undone(phone, t2)
    const laptop = both(play([5], t1, undefined, undefined, 'deny'), used)
    expect(laptop.undo).toEqual({ day: '2026-12-12', id: 'b-02' })
    expect(undo(laptop, t3)).toEqual({ ok: false, error: 'used-today' })
    // The building it brought back waits on top of the deck on both.
    expect(deck(laptop, many, t3)[0].id).toBe('b-02')
  })

  it('a building decided again on one device is no longer waiting on the other', () => {
    const waiting = undone(play([1, 2], t1, undefined, undefined, 'deny'), t2)
    const decided = play([2], t3, () => 0, waiting)
    const m = both(waiting, decided)
    expect(m.undo).toEqual({ day: '2026-12-12', id: 'b-02', redone: true })
    expect(reopened(m, t3)).toBeNull()
    expect(m.approvedToday).toEqual(['b-02'])
    expect(m.matches.map((x) => x.id)).toEqual(['b-02'])
  })

  it('keeps the later of the two last swipes', () => {
    const phone = play([1], t1, undefined, undefined, 'deny')
    const laptop = play([2], t2)
    expect(both(phone, laptop).last).toEqual({ day: '2026-12-12', id: 'b-02', direction: 'approve', at: t2.toISOString() })
    // The last swipe was an approval, so there is nothing to undo.
    expect(undoable(both(phone, laptop), t3)).toBeNull()
  })

  it('settles two undos used apart from each other the same way from either side', () => {
    const phone = undone(play([1, 2], t1, undefined, undefined, 'deny'), t2)
    const laptop = undone(play([3, 4], t1, undefined, undefined, 'deny'), t2)
    expect(both(phone, laptop).undo).toEqual({ day: '2026-12-12', id: 'b-02' })
    // One that was already decided again wins over one still waiting.
    const decided = play([4], t3, undefined, laptop, 'deny')
    expect(both(phone, decided).undo).toEqual({ day: '2026-12-12', id: 'b-04', redone: true })
  })

  it("forgets yesterday's undo and last swipe", () => {
    const yesterday = at('2026-12-11T09:00:00')
    const old = undone(play([1, 2], yesterday, undefined, undefined, 'deny'), yesterday)
    const m = both(old, play([7], yesterday, undefined, undefined, 'deny'))
    expect(m.undo).toBeUndefined()
    expect(m.last).toBeUndefined()
  })

  it('laterSwipe and mergeUndo ignore anything that is not from today', () => {
    const d = '2026-12-12'
    const swipeAt = (id: string, time: string, day = d) => ({ day, id, direction: 'deny' as const, at: time })
    expect(laterSwipe(undefined, undefined, d)).toBeUndefined()
    expect(laterSwipe(swipeAt('a', '2026-12-11T09:00:00.000Z', '2026-12-11'), undefined, d)).toBeUndefined()
    expect(laterSwipe(swipeAt('a', '2026-12-12T09:00:00.000Z'), swipeAt('b', '2026-12-12T08:00:00.000Z'), d)?.id).toBe('a')
    // The same moment on both: the choice doesn't depend on the order.
    const tie = [swipeAt('a', '2026-12-12T09:00:00.000Z'), swipeAt('b', '2026-12-12T09:00:00.000Z')] as const
    expect(laterSwipe(tie[0], tie[1], d)).toEqual(laterSwipe(tie[1], tie[0], d))
    expect(mergeUndo({ day: '2026-12-11', id: 'a' }, undefined, d)).toBeUndefined()
    expect(mergeUndo({ day: d, id: 'a' }, { day: d, id: 'a', redone: true }, d)).toEqual({ day: d, id: 'a', redone: true })
  })
})

describe('mergeProgress, with many random pairs and triples of devices', () => {
  const ids = Array.from({ length: 60 }, (_, i) => `b-${String(i).padStart(2, '0')}`)
  const pad = (n: number) => String(n).padStart(2, '0')
  // Each device saw up to 20 buildings today, so three of them stay within the daily limit on
  // buildings seen. (Past that limit the cap keeps the lowest ids, and the result can depend on
  // the order three devices are merged in.)
  function device(r: () => number): GameState {
    const pick = (p: number) => ids.filter(() => r() < p)
    const seen = pick(r() * 0.3).slice(0, 20)
    const approved = seen.filter(() => r() < 0.3).slice(0, DAILY_APPROVALS)
    const s: GameState = {
      ...newState(today), seenToday: seen, swipesToday: seen.length, approvedToday: approved,
      matches: pick(0.1).map((id) => ({ id, at: new Date(Date.UTC(2026, 11, 1 + Math.floor(r() * 12), Math.floor(r() * 24))).toISOString() })),
      totals: { approved: Math.floor(r() * 100), denied: Math.floor(r() * 100) },
    }
    if (r() < 0.7) s.lastSeen = Object.fromEntries(pick(0.3).map((id) => [id, `2026-12-${pad(1 + Math.floor(r() * 12))}`]))
    if (r() < 0.7) s.streak = { count: 1 + Math.floor(r() * 5), lastDay: r() < 0.5 ? '2026-12-12' : '2026-12-11' }
    const any = () => seen[Math.floor(r() * seen.length)]
    if (seen.length && r() < 0.7) {
      const id = any()
      s.last = { day: s.day, id, direction: approved.includes(id) ? 'approve' : 'deny', at: new Date(Date.UTC(2026, 11, 12, Math.floor(r() * 20))).toISOString() }
    }
    if (seen.length && r() < 0.4) s.undo = r() < 0.5 ? { day: s.day, id: any() } : { day: s.day, id: any(), redone: true }
    return s
  }

  it('is the same in either order, changes nothing when repeated, groups either way, and loses no match', () => {
    const r = seededRandom(20261212)
    for (let i = 0; i < 500; i++) {
      const [a, b, c] = [device(r), device(r), device(r)]
      const ab = mergeProgress(a, b, today)
      expect(mergeProgress(b, a, today)).toEqual(ab)
      expect(mergeProgress(ab, a, today)).toEqual(ab)
      expect(mergeProgress(ab, ab, today)).toEqual(ab)
      expect(mergeProgress(ab, c, today)).toEqual(mergeProgress(a, mergeProgress(b, c, today), today))
      expect(ab.approvedToday!.length).toBeLessThanOrEqual(DAILY_APPROVALS)
      expect(ab.seenToday.length).toBeLessThanOrEqual(DAILY_SEEN)
      for (const m of [...a.matches, ...b.matches]) expect(ab.matches.map((x) => x.id)).toContain(m.id)
    }
  })
})
