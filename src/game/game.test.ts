import { describe, expect, it } from 'vitest'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import {
  DAILY_APPROVALS, DAILY_SEEN, YES_BACK_MIN, approvalsLeft, bestStreak, currentStreak, dayEnd, dayKey, daySummary, deck, extendStreak, formatCountdown, msUntilReset,
  deckPosition, newState, playerNumbers, previousDay, reopened, rollover, seenLeft, streakDoneToday, streakOf, streakMilestone, swipe, todaysDeck, undo, undoable, type GameState,
} from './game'
import { buildingOfTheDay } from './featured'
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

const lots = Array.from({ length: DAILY_SEEN + 5 }, (_, i) => ({ ...buildings[0], id: `lot-${i}` }))

describe('daily limits', () => {
  it('starts with all approvals and the full number of buildings to see', () => {
    const s = newState(morning)
    expect(approvalsLeft(s, morning)).toBe(DAILY_APPROVALS)
    expect(seenLeft(s, morning)).toBe(DAILY_SEEN)
    expect(dayEnd(s, morning)).toBeNull()
  })

  it('denying is free: it uses no approvals', () => {
    let s = newState(morning)
    for (let i = 0; i < 20; i++) s = must(swipe(s, lots[i], 'deny', morning))
    expect(approvalsLeft(s, morning)).toBe(DAILY_APPROVALS)
    expect(seenLeft(s, morning)).toBe(DAILY_SEEN - 20)
    expect(dayEnd(s, morning)).toBeNull()
  })

  it('each approval uses one, matched or not, and the day ends when they run out', () => {
    let s = newState(morning)
    s = must(swipe(s, lots[0], 'approve', morning, always))
    s = must(swipe(s, lots[1], 'approve', morning, never))
    expect(approvalsLeft(s, morning)).toBe(DAILY_APPROVALS - 2)
    for (let i = 2; i < DAILY_APPROVALS; i++) s = must(swipe(s, lots[i], 'approve', morning, never))
    expect(approvalsLeft(s, morning)).toBe(0)
    expect(dayEnd(s, morning)).toBe('out-of-approvals')
    expect(swipe(s, lots[DAILY_APPROVALS], 'approve', morning)).toEqual({ ok: false, error: 'no-approvals-left' })
    expect(swipe(s, lots[DAILY_APPROVALS], 'deny', morning)).toEqual({ ok: false, error: 'no-approvals-left' })
  })

  it('the day also ends after seeing the daily number of buildings, even with approvals left', () => {
    let s = newState(morning)
    for (let i = 0; i < 3; i++) s = must(swipe(s, lots[i], 'approve', morning, never))
    for (let i = 3; i < DAILY_SEEN; i++) s = must(swipe(s, lots[i], 'deny', morning))
    expect(seenLeft(s, morning)).toBe(0)
    expect(approvalsLeft(s, morning)).toBe(DAILY_APPROVALS - 3)
    expect(dayEnd(s, morning)).toBe('seen-limit')
    expect(swipe(s, lots[DAILY_SEEN], 'approve', morning)).toEqual({ ok: false, error: 'seen-limit' })
    expect(swipe(s, lots[DAILY_SEEN], 'deny', morning)).toEqual({ ok: false, error: 'seen-limit' })
  })

  it('resets at local midnight, but keeps matches, and unused approvals do not carry over', () => {
    let s = must(swipe(newState(morning), buildings[0], 'approve', morning, always))
    s = must(swipe(s, buildings[1], 'deny', morning))
    expect(rollover(s, at('2026-12-12T23:59:59')).seenToday).toHaveLength(2)
    const tomorrow = at('2026-12-13T00:00:01')
    s = rollover(s, tomorrow)
    expect(s.swipesToday).toBe(0)
    expect(s.seenToday).toEqual([])
    expect(s.approvedToday).toEqual([])
    expect(approvalsLeft(s, tomorrow)).toBe(DAILY_APPROVALS)
    expect(seenLeft(s, tomorrow)).toBe(DAILY_SEEN)
    expect(s.matches).toHaveLength(1)
  })

  it('saves from before approvals had their own limit count today’s swipes as approvals', () => {
    const old: GameState = { ...newState(morning), swipesToday: 4, seenToday: ['a', 'b', 'c', 'd'] }
    delete old.approvedToday
    expect(approvalsLeft(old, morning)).toBe(DAILY_APPROVALS - 4)
    const next = must(swipe(old, lots[0], 'deny', morning))
    expect(next.approvedToday).toEqual(['a', 'b', 'c', 'd'])
    expect(approvalsLeft(next, morning)).toBe(DAILY_APPROVALS - 4)
  })

  it('uses the local date', () => {
    expect(dayKey(at('2026-12-12T23:30:00'))).toBe('2026-12-12')
  })
})

describe('deck', () => {
  /** The deck behind the building of the day, which goes first whatever the order below it. */
  const behind = (s: GameState, list: readonly Building[], when: Date) => {
    const first = buildingOfTheDay(list, dayKey(when))
    return deck(s, list, when).map((b) => b.id).filter((id) => id !== first?.id)
  }

  it('shows buildings the player has never seen before ones they have', () => {
    const day1 = at('2026-12-12T09:00:00')
    const day2 = at('2026-12-13T09:00:00')
    let s = newState(day1)
    const seen = deck(s, lots, day1).slice(0, 12).map((b) => b.id)
    for (const id of seen) s = must(swipe(s, lots.find((b) => b.id === id)!, 'deny', day1))
    const next = behind(s, lots, day2)
    const firstSeenAgain = Math.min(...next.filter((id) => seen.includes(id)).map((id) => next.indexOf(id)))
    expect(firstSeenAgain).toBe(next.filter((id) => !seen.includes(id)).length) // every unseen building comes first
  })

  it('sends a denied building to the back of the line, behind ones seen longer ago', () => {
    const d1 = at('2026-12-12T09:00:00')
    const d2 = at('2026-12-13T09:00:00')
    const d3 = at('2026-12-14T09:00:00')
    const three = lots.slice(0, 3)
    let s = newState(d1)
    s = must(swipe(s, three[0], 'deny', d1))
    s = must(swipe(s, three[1], 'deny', d2))
    const first = buildingOfTheDay(three, dayKey(d3))!.id
    expect(behind(s, three, d3)).toEqual([three[2].id, three[0].id, three[1].id].filter((id) => id !== first))
  })

  it('remembers when unmatched buildings were last shown, and forgets matched ones', () => {
    let s = must(swipe(newState(morning), lots[0], 'deny', morning))
    s = must(swipe(s, lots[1], 'approve', morning, never))
    s = must(swipe(s, lots[2], 'approve', morning, always))
    expect(s.lastSeen).toEqual({ 'lot-0': '2026-12-12', 'lot-1': '2026-12-12' })
    const later = at('2026-12-13T09:00:00')
    s = must(swipe(s, lots[1], 'approve', later, always))
    expect(s.lastSeen).toEqual({ 'lot-0': '2026-12-12' })
  })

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

describe('the day so far', () => {
  it('counts today\'s approvals and denials, and lists the buildings matched today', () => {
    let state = newState(morning)
    state = must(swipe(state, buildings[0], 'approve', at('2026-12-12T09:01:00'), always))
    state = must(swipe(state, buildings[1], 'deny', at('2026-12-12T09:02:00'), always))
    state = must(swipe(state, buildings[2], 'approve', at('2026-12-12T09:03:00'), never))
    state = must(swipe(state, buildings[3], 'approve', at('2026-12-12T23:59:00'), always))
    expect(daySummary(state, at('2026-12-12T23:59:30'))).toEqual({ approved: 3, denied: 1, matched: [buildings[0].id, buildings[3].id] })
  })

  it('starts again at midnight: yesterday\'s matches stay in the portfolio but not in today', () => {
    const state = must(swipe(newState(morning), buildings[0], 'approve', at('2026-12-12T23:59:00'), always))
    expect(state.matches).toHaveLength(1)
    expect(daySummary(state, at('2026-12-13T00:00:30'))).toEqual({ approved: 0, denied: 0, matched: [] })
  })

  it('treats a save from before approvals were recorded as all approvals, and ignores a bad date', () => {
    const old: GameState = { version: 1, day: '2026-12-12', swipesToday: 2, seenToday: ['a', 'b'], matches: [{ id: 'a', at: 'not a date' }], totals: { approved: 2, denied: 0 } }
    expect(daySummary(old, morning)).toEqual({ approved: 2, denied: 0, matched: [] })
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

  it('names the day a streak reaches a week, a month, a hundred days and a year', () => {
    expect(streakMilestone(7)).toBe('a full week')
    expect(streakMilestone(30)).toBe('a whole month')
    expect(streakMilestone(100)).toBe('triple digits')
    expect(streakMilestone(365)).toBe('a full year')
  })

  it('has no name for an ordinary day, including the days either side of a milestone', () => {
    for (const count of [0, 1, 6, 8, 29, 31, 99, 101, 364, 366]) expect(streakMilestone(count)).toBeNull()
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
    expect(s.streak).toEqual({ count: 1, lastDay: '2026-12-14', best: 2 })
  })

  it('works across month and year ends', () => {
    expect(previousDay('2027-01-01')).toBe('2026-12-31')
    expect(previousDay('2028-03-01')).toBe('2028-02-29')
    expect(extendStreak({ count: 4, lastDay: '2026-12-31' }, '2027-01-01')).toEqual({ count: 5, lastDay: '2027-01-01' })
  })

  it('remembers the longest streak after it ends, and only writes it down while it is longer', () => {
    let s = newState(morning)
    for (const day of ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']) s = swipeOn(s, `${day}T09:00:00`, 1)
    expect(s.streak).toEqual({ count: 4, lastDay: '2026-12-04' })
    s = swipeOn(s, '2026-12-07T09:00:00', 2)
    expect(s.streak).toEqual({ count: 1, lastDay: '2026-12-07', best: 4 })
    expect(bestStreak(s.streak)).toBe(4)
    for (const day of ['2026-12-08', '2026-12-09', '2026-12-10']) s = swipeOn(s, `${day}T09:00:00`, 3)
    expect(s.streak).toEqual({ count: 4, lastDay: '2026-12-10' })
    s = swipeOn(s, '2026-12-11T09:00:00', 4)
    expect(s.streak).toEqual({ count: 5, lastDay: '2026-12-11' })
    expect(bestStreak(s.streak)).toBe(5)
    expect(bestStreak(undefined)).toBe(0)
    expect(streakOf(3, '2026-12-11', 3)).toEqual({ count: 3, lastDay: '2026-12-11' })
    expect(streakOf(3, '2026-12-11', 8)).toEqual({ count: 3, lastDay: '2026-12-11', best: 8 })
  })

  it('survives the local date going back a day (flying west over the date line, or the clock set back)', () => {
    let s = newState(morning)
    for (const day of ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']) s = swipeOn(s, `${day}T09:00:00`, 1)
    expect(s.streak).toEqual({ count: 4, lastDay: '2026-12-13' })
    // Now it is the 12th again where the player is.
    expect(currentStreak(s, at('2026-12-12T20:00:00'))).toBe(4)
    s = swipeOn(s, '2026-12-12T20:00:00', 2)
    expect(s.streak).toEqual({ count: 4, lastDay: '2026-12-13' })
    expect(streakDoneToday(s, at('2026-12-12T21:00:00'))).toBe(true)
    s = swipeOn(s, '2026-12-13T09:00:00', 3)
    s = swipeOn(s, '2026-12-14T09:00:00', 4)
    expect(s.streak).toEqual({ count: 5, lastDay: '2026-12-14' })
  })

  it('starts over after a clock that was set far ahead is put right, keeping the record', () => {
    const wrong = swipeOn(newState(morning), '2027-06-01T09:00:00', 1)
    expect(currentStreak(wrong, morning)).toBe(0)
    expect(swipeOn(wrong, '2026-12-12T09:00:00', 2).streak).toEqual({ count: 1, lastDay: '2026-12-12' })
    expect(extendStreak({ count: 1, lastDay: '2026-12-14' }, '2026-12-12')).toEqual({ count: 1, lastDay: '2026-12-12' })
  })

  it('treats saves from before streaks as no streak', () => {
    const old = { ...newState(morning) }
    delete old.streak
    expect(currentStreak(old, morning)).toBe(0)
    expect(swipeOn(old, '2026-12-12T09:00:00', 1).streak).toEqual({ count: 1, lastDay: '2026-12-12' })
  })
})

describe('second thoughts: undoing a denial', () => {
  const later = at('2026-12-12T09:05:00')
  const tomorrow = at('2026-12-13T09:00:00')
  function undone(s: GameState, when = later): GameState {
    const r = undo(s, when)
    if (!r.ok) throw new Error(r.error)
    return r.state
  }
  const denied = (n: number, from = newState(morning)) => lots.slice(0, n).reduce((s, b) => must(swipe(s, b, 'deny', morning)), from)

  it('brings back the last building if it was denied, on top of the deck', () => {
    const s = denied(3)
    expect(undoable(s, later)).toBe('lot-2')
    const r = undo(s, later)
    expect(r.ok && r.id).toBe('lot-2')
    const back = undone(s)
    expect(reopened(back, later)).toBe('lot-2')
    expect(deck(back, lots, later)[0].id).toBe('lot-2')
    // Only the last one: the building before it stays denied.
    expect(deck(back, lots, later).map((b) => b.id)).not.toContain('lot-1')
  })

  it("can't undo an approval, matched or not, so nobody can roll for a match again", () => {
    const missed = must(swipe(denied(1), lots[1], 'approve', morning, never))
    expect(undo(missed, later)).toEqual({ ok: false, error: 'was-approved' })
    const matched = must(swipe(denied(1), lots[1], 'approve', morning, always))
    expect(undo(matched, later)).toEqual({ ok: false, error: 'was-approved' })
    expect(undoable(matched, later)).toBeNull()
  })

  it('has nothing to undo before the first swipe of the day', () => {
    expect(undo(newState(morning), later)).toEqual({ ok: false, error: 'nothing-to-undo' })
    // Yesterday's last denial is gone by today.
    expect(undo(denied(2), tomorrow)).toEqual({ ok: false, error: 'nothing-to-undo' })
  })

  it('works once a day', () => {
    let s = undone(denied(2))
    s = must(swipe(s, lots[1], 'deny', later))
    s = must(swipe(s, lots[2], 'deny', later))
    expect(undo(s, later)).toEqual({ ok: false, error: 'used-today' })
    expect(undoable(s, later)).toBeNull()
    // Also while the building it brought back is still waiting to be decided.
    expect(undo(undone(denied(2)), later)).toEqual({ ok: false, error: 'used-today' })
  })

  it('comes back at midnight', () => {
    let s = undone(denied(2))
    s = must(swipe(s, lots[1], 'deny', later))
    s = must(swipe(s, lots[5], 'deny', tomorrow))
    expect(undoable(s, tomorrow)).toBe('lot-5')
    expect(undone(s, tomorrow).undo).toEqual({ day: '2026-12-13', id: 'lot-5' })
    // A new day forgets yesterday's undo and last swipe.
    const fresh = rollover(undone(denied(2)), tomorrow)
    expect(fresh.undo).toBeUndefined()
    expect(fresh.last).toBeUndefined()
    expect(reopened(fresh, tomorrow)).toBeNull()
  })

  it("doesn't use up another of the day's buildings", () => {
    const s = denied(3)
    const back = undone(s)
    expect(seenLeft(back, later)).toBe(DAILY_SEEN - 3)
    expect(deckPosition(s, todaysDeck(s, lots, later).length, later)).toEqual({ n: 4, of: DAILY_SEEN })
    expect(deckPosition(back, todaysDeck(back, lots, later).length, later)).toEqual({ n: 3, of: DAILY_SEEN })
    const again = must(swipe(back, lots[2], 'deny', later))
    expect(seenLeft(again, later)).toBe(DAILY_SEEN - 3)
    expect(again.seenToday).toEqual(['lot-0', 'lot-1', 'lot-2'])
    expect(deckPosition(again, todaysDeck(again, lots, later).length, later)).toEqual({ n: 4, of: DAILY_SEEN })
  })

  it('hands back no approval: approving the building this time costs one as usual', () => {
    const back = undone(denied(3))
    expect(approvalsLeft(back, later)).toBe(DAILY_APPROVALS)
    const r = swipe(back, lots[2], 'approve', later, always)
    expect(r.ok && r.matched).toBe(true)
    const s = must(r)
    expect(approvalsLeft(s, later)).toBe(DAILY_APPROVALS - 1)
    expect(s.approvedToday).toEqual(['lot-2'])
    expect(s.matches.map((m) => m.id)).toEqual(['lot-2'])
    expect(daySummary(s, later)).toEqual({ approved: 1, denied: 2, matched: ['lot-2'] })
    expect(reopened(s, later)).toBeNull()
    expect(s.undo).toEqual({ day: '2026-12-12', id: 'lot-2', redone: true })
  })

  it('counts the second decision once in the all-time totals', () => {
    const s = denied(3)
    expect(s.totals).toEqual({ approved: 0, denied: 3 })
    const back = undone(s)
    expect(back.totals).toEqual({ approved: 0, denied: 3 })
    expect(must(swipe(back, lots[2], 'deny', later)).totals).toEqual({ approved: 0, denied: 3 })
    // All-time counts only go up (they are merged across devices by taking the larger), so
    // the denial that was taken back stays counted.
    expect(must(swipe(back, lots[2], 'approve', later, never)).totals).toEqual({ approved: 1, denied: 3 })
  })

  it('the building that came back is the only one that can be swiped twice', () => {
    const back = undone(denied(3))
    expect(swipe(back, lots[1], 'approve', later)).toEqual({ ok: false, error: 'already-seen' })
    const again = must(swipe(back, lots[2], 'deny', later))
    expect(swipe(again, lots[2], 'approve', later)).toEqual({ ok: false, error: 'already-seen' })
  })

  it('works on the last building of the day, and the day ends again once it is decided', () => {
    const full = denied(DAILY_SEEN)
    expect(dayEnd(full, later)).toBe('seen-limit')
    const back = undone(full)
    expect(dayEnd(back, later)).toBeNull()
    expect(todaysDeck(back, lots, later).map((b) => b.id)).toEqual([`lot-${DAILY_SEEN - 1}`])
    expect(deckPosition(back, 1, later)).toEqual({ n: DAILY_SEEN, of: DAILY_SEEN })
    const again = must(swipe(back, lots[DAILY_SEEN - 1], 'approve', later, never))
    expect(dayEnd(again, later)).toBe('seen-limit')
    expect(again.seenToday).toHaveLength(DAILY_SEEN)
    expect(todaysDeck(again, lots, later)).toEqual([])
  })

  it('offers no card that cannot be swiped when the building that came back is retired the same day', () => {
    const back = undone(denied(DAILY_SEEN))
    const updated = lots.filter((b) => b.id !== `lot-${DAILY_SEEN - 1}`) // a new building list, without it
    // Every card on offer can be swiped.
    for (const b of todaysDeck(back, updated, later)) expect(swipe(back, b, 'deny', later).ok).toBe(true)
    const some = undone(denied(5))
    const fewer = lots.filter((b) => b.id !== 'lot-4')
    expect(todaysDeck(some, fewer, later)).toHaveLength(DAILY_SEEN - 5)
  })

  it('is no use with no approvals left', () => {
    let s = newState(morning)
    for (let i = 0; i < DAILY_APPROVALS; i++) s = must(swipe(s, lots[i], 'approve', morning, never))
    // The last swipe was a denial made on another device (see mergeProgress).
    s = { ...s, seenToday: [...s.seenToday, 'lot-30'], last: { day: s.day, id: 'lot-30', direction: 'deny', at: later.toISOString() } }
    expect(undo(s, later)).toEqual({ ok: false, error: 'out-of-approvals' })
  })

  it("leaves a building alone if it was approved on another device in the meantime", () => {
    const s = denied(2)
    const elsewhere: GameState = { ...s, approvedToday: ['lot-1'] }
    expect(undo(elsewhere, later)).toEqual({ ok: false, error: 'was-approved' })
    const back: GameState = { ...undone(s), matches: [{ id: 'lot-1', at: later.toISOString() }] }
    expect(reopened(back, later)).toBeNull()
    expect(deck(back, lots, later).map((b) => b.id)).not.toContain('lot-1')
  })

  it('keeps the deck in the same order behind the building that came back', () => {
    const s = denied(3)
    const before = deck(s, lots, later).map((b) => b.id)
    expect(deck(undone(s), lots, later).map((b) => b.id)).toEqual(['lot-2', ...before])
  })

  it('does not change the state it was given', () => {
    const s = denied(2)
    const copy = JSON.parse(JSON.stringify(s))
    undo(s, later)
    swipe(undone(s), lots[1], 'approve', later, always)
    expect(s).toEqual(copy)
  })
})

describe('building of the day', () => {
  const featured = buildingOfTheDay(lots, dayKey(morning))!

  it('opens the deck, for a player who has never swiped and for one who has', () => {
    expect(deck(newState(morning), lots, morning)[0].id).toBe(featured.id)
    // Even one who denied it yesterday, which would otherwise send it to the back of the line.
    const yesterday = at('2026-12-11T09:00:00')
    const denied = must(swipe(newState(yesterday), featured, 'deny', yesterday))
    expect(deck(denied, lots, morning)[0].id).toBe(featured.id)
  })

  it('appears once, and the rest of the deck keeps its order', () => {
    const ids = deck(newState(morning), lots, morning).map((b) => b.id)
    expect(ids.filter((id) => id === featured.id)).toHaveLength(1)
    expect(new Set(ids).size).toBe(lots.length)
    const tomorrow = at('2026-12-13T09:00:00')
    // The day after, it is back among the others, wherever the shuffle puts it.
    expect(deck(newState(tomorrow), lots, tomorrow)[0].id).toBe(buildingOfTheDay(lots, '2026-12-13')!.id)
  })

  it('is skipped for a player who already matched with it, and nothing takes its place', () => {
    const before = at('2026-12-10T09:00:00')
    const matched = must(swipe(newState(before), featured, 'approve', before, always))
    const ids = deck(matched, lots, morning).map((b) => b.id)
    expect(ids).not.toContain(featured.id)
    expect(ids).toEqual(deck(newState(morning), lots, morning).map((b) => b.id).filter((id) => id !== featured.id))
  })

  it('is gone for the day once it has been swiped', () => {
    const s = must(swipe(newState(morning), featured, 'deny', morning))
    expect(deck(s, lots, morning).map((b) => b.id)).not.toContain(featured.id)
  })

  it('waits behind a building that Undo brought back', () => {
    const other = lots.find((b) => b.id !== featured.id)!
    const s = must(swipe(newState(morning), other, 'deny', morning))
    const r = undo(s, morning)
    if (!r.ok) throw new Error(r.error)
    expect(deck(r.state, lots, morning).slice(0, 2).map((b) => b.id)).toEqual([other.id, featured.id])
  })
})

describe('your numbers', () => {
  const base = newState(new Date('2026-12-12T09:00:00'))
  const withTotals = (approved: number, denied: number, matches: number): GameState => ({
    ...base,
    totals: { approved, denied },
    matches: Array.from({ length: matches }, (_, i) => ({ id: `m${i}`, at: '2026-12-01T10:00:00.000Z' })),
  })

  it('starts at nothing, with no approve-back rate to show', () => {
    expect(playerNumbers(base)).toEqual({ approved: 0, denied: 0, matches: 0, bestStreak: 0, yesBack: null })
  })

  it('counts all-time approvals, denials, matches and the longest streak', () => {
    const s = { ...withTotals(12, 30, 7), streak: { count: 2, lastDay: '2026-12-12', best: 9 } }
    expect(playerNumbers(s)).toEqual({ approved: 12, denied: 30, matches: 7, bestStreak: 9, yesBack: 58 })
  })

  it('waits for a few approvals before saying how often buildings approve back', () => {
    expect(playerNumbers(withTotals(YES_BACK_MIN - 1, 0, 3)).yesBack).toBeNull()
    expect(playerNumbers(withTotals(YES_BACK_MIN, 0, 3)).yesBack).toBe(60)
    expect(playerNumbers(withTotals(8, 0, 0)).yesBack).toBe(0)
  })

  it('never says more than 100%, even if a merged save has more matches than approvals', () => {
    expect(playerNumbers(withTotals(5, 0, 9)).yesBack).toBe(100)
  })
})
