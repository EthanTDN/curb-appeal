import { afterEach, describe, expect, it, vi } from 'vitest'
import { THRESHOLD, buzz, cardMotion } from './swipeFeel'

describe('cardMotion', () => {
  it('follows the finger with no transition while dragging', () => {
    const m = cardMotion(50, 20, true, null, false)
    expect(m.top.transition).toBe('none')
    expect(m.top.transform).toContain('translate(50px')
    expect(m.lean).toBeCloseTo(50 / THRESHOLD)
  })

  it('springs back to center on release', () => {
    const m = cardMotion(0, 0, false, null, false)
    expect(m.top.transform).toContain('translate(0px, 0px)')
    expect(m.top.transition).toMatch(/cubic-bezier/)
  })

  it('grows the next card as the top one is dragged away', () => {
    const still = cardMotion(0, 0, true, null, false)
    const half = cardMotion(THRESHOLD / 2, 0, true, null, false)
    const gone = cardMotion(0, 0, false, 'approve', false)
    expect(still.next.transform).toBe('translateY(10px) scale(0.96)')
    expect(half.next.transform).toBe('translateY(5px) scale(0.98)')
    expect(gone.next.transform).toBe('translateY(0px) scale(1)')
  })

  it('flies off in the decided direction', () => {
    expect(cardMotion(0, 0, false, 'approve', false).lean).toBe(1)
    expect(cardMotion(0, 0, false, 'deny', false).lean).toBe(-1)
  })

  it('uses no animation at all for reduced-motion users', () => {
    for (const leaving of [null, 'approve', 'deny'] as const) {
      const m = cardMotion(30, 0, false, leaving, true)
      expect(m.top.transition).toBe('none')
      expect(m.next.transition).toBe('none')
    }
  })
})

describe('buzz', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('vibrates differently for approve and deny', () => {
    const vibrate = vi.fn()
    vi.stubGlobal('navigator', { vibrate })
    buzz('approve')
    buzz('deny')
    expect(vibrate).toHaveBeenNthCalledWith(1, [14, 40, 14])
    expect(vibrate).toHaveBeenNthCalledWith(2, 10)
  })

  it('does nothing where vibration is missing or blocked', () => {
    vi.stubGlobal('navigator', {})
    expect(() => buzz('approve')).not.toThrow()
    vi.stubGlobal('navigator', { vibrate: () => { throw new Error('blocked') } })
    expect(() => buzz('deny')).not.toThrow()
  })
})
