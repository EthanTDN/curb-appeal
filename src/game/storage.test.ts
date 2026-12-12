import { describe, expect, it } from 'vitest'
import raw from '../data/buildings.json'
import type { Building } from '../data/schema'
import { newState, swipe } from './game'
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
