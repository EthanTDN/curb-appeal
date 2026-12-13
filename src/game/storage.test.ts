import { describe, expect, it } from 'vitest'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import { currentStreak, daySummary, deck, newState, playerNumbers, swipe, undo } from './game'
import { STORAGE_KEY, clearState, loadState, memoryStorage, saveState } from './storage'

const now = new Date('2026-12-12T09:00:00')

describe('storage', () => {
  it('round-trips the game state', () => {
    const kv = memoryStorage()
    const r = swipe(newState(now), raw[0] as Building, 'approve', now, () => 0)
    if (!r.ok) throw new Error()
    saveState(kv, r.state)
    expect(loadState(kv, now)).toEqual(r.state)
  })

  it('starts fresh when nothing is saved or the save is corrupted', () => {
    expect(loadState(memoryStorage(), now)).toEqual(newState(now))
    expect(loadState(memoryStorage({ [STORAGE_KEY]: '{oops' }), now)).toEqual(newState(now))
    expect(loadState(memoryStorage({ [STORAGE_KEY]: '{"version":9}' }), now)).toEqual(newState(now))
  })

  it('starts fresh, rather than crash, on a save with damaged parts', () => {
    const buildings = raw as Building[]
    const damaged = [
      { totals: null }, { totals: { approved: 'x' } }, { matches: [null] }, { matches: [{ id: 3 }] },
      { seenToday: [null] }, { approvedToday: 'abc' }, { lastSeen: 'x' }, { streak: { count: 'a' } }, { last: 7 }, { undo: 'x' },
    ]
    for (const part of damaged) {
      const s = loadState(memoryStorage({ [STORAGE_KEY]: JSON.stringify({ ...newState(now), ...part }) }), now)
      expect(s, JSON.stringify(part)).toEqual(newState(now))
      // and the game can be played from it
      playerNumbers(s)
      currentStreak(s, now)
      daySummary(s, now)
      deck(s, buildings, now)
      undo(s, now)
      expect(swipe(s, buildings[0], 'approve', now, () => 0).ok).toBe(true)
    }
  })

  it('keeps a save from before approvals, streaks and undo had their own fields', () => {
    const old = { version: 1, day: '2026-12-12', swipesToday: 2, seenToday: ['a', 'b'], matches: [{ id: 'a', at: now.toISOString() }], totals: { approved: 2, denied: 0 } }
    expect(loadState(memoryStorage({ [STORAGE_KEY]: JSON.stringify(old) }), now)).toEqual(old)
  })

  it('rolls an old save over to today', () => {
    const kv = memoryStorage()
    saveState(kv, { ...newState(now), swipesToday: 7, seenToday: ['x'] })
    const later = loadState(kv, new Date('2026-12-14T09:00:00'))
    expect(later.swipesToday).toBe(0)
    expect(later.day).toBe('2026-12-14')
  })

  it('clears progress', () => {
    const kv = memoryStorage()
    saveState(kv, newState(now))
    clearState(kv)
    expect(kv.get(STORAGE_KEY)).toBeNull()
  })
})
