import { afterEach, describe, expect, it, vi } from 'vitest'
import { FLICK_MIN, FLICK_SPEED, THRESHOLD, buzz, cardMotion, releaseDecision, releaseSpeed } from './swipeFeel'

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

describe('releaseSpeed', () => {
  it('is the sideways speed over the last moments of the drag', () => {
    const trail = [{ t: 0, x: 100 }, { t: 900, x: 110 }, { t: 950, x: 130 }, { t: 1000, x: 170 }]
    // Only the last 100ms count: 60px in 100ms.
    expect(releaseSpeed(trail, 1000)).toBeCloseTo(0.6)
  })

  it('is negative moving left', () => {
    expect(releaseSpeed([{ t: 0, x: 200 }, { t: 40, x: 160 }], 45)).toBeCloseTo(-1)
  })

  it('is zero when the finger had come to rest before letting go', () => {
    expect(releaseSpeed([{ t: 0, x: 100 }, { t: 30, x: 180 }], 400)).toBe(0)
  })

  it('is zero with nothing to measure', () => {
    expect(releaseSpeed([], 10)).toBe(0)
    expect(releaseSpeed([{ t: 5, x: 100 }], 10)).toBe(0)
    expect(releaseSpeed([{ t: 5, x: 100 }, { t: 5, x: 140 }], 10)).toBe(0)
  })
})

describe('releaseDecision', () => {
  it('decides when the card is let go far enough to one side, however slowly', () => {
    expect(releaseDecision(THRESHOLD + 1, 0)).toBe('approve')
    expect(releaseDecision(-THRESHOLD - 1, 0)).toBe('deny')
    expect(releaseDecision(THRESHOLD, 0)).toBeNull()
  })

  it('decides on a quick flick from closer in', () => {
    expect(releaseDecision(FLICK_MIN, FLICK_SPEED)).toBe('approve')
    expect(releaseDecision(-60, -1.2)).toBe('deny')
  })

  it('does not decide on a slow short drag, a twitch, or a flick the other way', () => {
    expect(releaseDecision(80, FLICK_SPEED - 0.01)).toBeNull()
    expect(releaseDecision(FLICK_MIN - 1, 2)).toBeNull()
    expect(releaseDecision(60, -1)).toBeNull()
    expect(releaseDecision(0, 2)).toBeNull()
  })

  it('does not take a quick stroke down the card for a flick', () => {
    expect(releaseDecision(40, 1, 90)).toBeNull()
    expect(releaseDecision(-40, -1, -90)).toBeNull()
    expect(releaseDecision(60, 1, 20)).toBe('approve')
  })

  it('takes a flick back toward the middle as a change of mind', () => {
    expect(releaseDecision(THRESHOLD + 40, -FLICK_SPEED)).toBeNull()
    expect(releaseDecision(-THRESHOLD - 40, 1)).toBeNull()
    // Drifting back slowly is not a flick: still decided.
    expect(releaseDecision(THRESHOLD + 40, -0.1)).toBe('approve')
  })
})
