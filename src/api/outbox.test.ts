import { describe, expect, it } from 'vitest'
import { memoryStorage } from '../game/storage'
import { DEVICE_KEY, OUTBOX_KEY, deviceId, fresh, loadOutbox, saveOutbox, withSwipe, withoutSent, type SwipeEvent } from './outbox'

const ev = (building: string, day = '2026-12-12', direction: SwipeEvent['direction'] = 'deny'): SwipeEvent => ({ building, direction, matched: false, day })

describe('deviceId', () => {
  it('is made once and kept', () => {
    const kv = memoryStorage()
    const id = deviceId(kv)
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
    expect(deviceId(kv)).toBe(id)
    expect(kv.get(DEVICE_KEY)).toBe(id)
    expect(deviceId(memoryStorage())).not.toBe(id)
  })

  it('replaces a saved id the API would refuse', () => {
    const kv = memoryStorage({ [DEVICE_KEY]: 'x' })
    expect(deviceId(kv, () => 'fresh-id-0123456789')).toBe('fresh-id-0123456789')
    expect(kv.get(DEVICE_KEY)).toBe('fresh-id-0123456789')
  })

  it('still works when storage refuses to save', () => {
    const kv = { ...memoryStorage(), set: () => { throw new Error('full') } }
    expect(deviceId(kv, () => 'only-this-visit-0000')).toBe('only-this-visit-0000')
  })
})

describe('the queue', () => {
  it('survives a reload', () => {
    const kv = memoryStorage()
    saveOutbox(kv, [ev('a'), ev('b')])
    expect(loadOutbox(kv)).toEqual([ev('a'), ev('b')])
  })

  it('takes no space when empty', () => {
    const kv = memoryStorage()
    saveOutbox(kv, [ev('a')])
    saveOutbox(kv, [])
    expect(kv.get(OUTBOX_KEY)).toBeNull()
    expect(loadOutbox(kv)).toEqual([])
  })

  it('ignores a damaged save', () => {
    expect(loadOutbox(memoryStorage({ [OUTBOX_KEY]: 'not json' }))).toEqual([])
    expect(loadOutbox(memoryStorage({ [OUTBOX_KEY]: '{"a":1}' }))).toEqual([])
    expect(loadOutbox(memoryStorage({ [OUTBOX_KEY]: JSON.stringify([ev('a'), { building: 'b' }, null, 7]) }))).toEqual([ev('a')])
  })

  it("doesn't crash when storage refuses to save", () => {
    const kv = { ...memoryStorage(), set: () => { throw new Error('full') } }
    expect(() => saveOutbox(kv, [ev('a')])).not.toThrow()
  })

  it('holds one swipe per building per day', () => {
    const queue = withSwipe(withSwipe([ev('a')], ev('b')), ev('a', '2026-12-12', 'approve'))
    expect(queue).toEqual([ev('b'), ev('a', '2026-12-12', 'approve')])
    expect(withSwipe(queue, ev('a', '2026-12-13'))).toHaveLength(3)
  })

  it('removes exactly what was sent', () => {
    const queue = [ev('a'), ev('b'), ev('a', '2026-12-13')]
    expect(withoutSent(queue, [ev('a'), ev('zzz')])).toEqual([ev('b'), ev('a', '2026-12-13')])
  })

  it("drops swipes the API wouldn't take any more", () => {
    const now = new Date(2026, 11, 12, 9)
    const queue = [ev('old', '2026-12-10'), ev('yesterday', '2026-12-11'), ev('today', '2026-12-12')]
    expect(fresh(queue, now).map((e) => e.building)).toEqual(['yesterday', 'today'])
  })
})
