import { describe, expect, it } from 'vitest'
import { SEEN_KEY, clearSeen, loadSeen, markSeen, saveSeen, seenOn } from './seenToday'
import { memoryStorage } from './storage'

describe('seen today', () => {
  it('counts only the day it was kept for', () => {
    const seen = { day: '2026-12-13', ids: ['a', 'b'] }
    expect([...seenOn(seen, '2026-12-13')]).toEqual(['a', 'b'])
    expect(seenOn(seen, '2026-12-14').size).toBe(0)
    expect(seenOn(null, '2026-12-13').size).toBe(0)
  })

  it('adds a match once, and starts over on a new day', () => {
    const first = markSeen(null, 'a', '2026-12-13')
    expect(first).toEqual({ day: '2026-12-13', ids: ['a'] })
    const second = markSeen(first, 'b', '2026-12-13')
    expect(second).toEqual({ day: '2026-12-13', ids: ['a', 'b'] })
    expect(markSeen(second, 'a', '2026-12-13')).toBe(second)
    expect(markSeen(second, 'c', '2026-12-14')).toEqual({ day: '2026-12-14', ids: ['c'] })
  })

  it('saves, loads and clears', () => {
    const kv = memoryStorage()
    expect(loadSeen(kv)).toBeNull()
    saveSeen(kv, { day: '2026-12-13', ids: ['a'] })
    expect(loadSeen(kv)).toEqual({ day: '2026-12-13', ids: ['a'] })
    clearSeen(kv)
    expect(kv.get(SEEN_KEY)).toBeNull()
  })

  it('ignores a saved list that does not make sense', () => {
    for (const bad of ['not json', '[]', '{"day":"Saturday","ids":[]}', '{"day":"2026-12-13","ids":"a"}', '{"day":"2026-12-13","ids":[1]}', 'null']) {
      expect(loadSeen(memoryStorage({ [SEEN_KEY]: bad }))).toBeNull()
    }
  })
})
