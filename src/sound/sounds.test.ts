import { describe, expect, it } from 'vitest'
import { SOUNDS, soundLength, type SoundName, type Tone } from './sounds'

const names = Object.keys(SOUNDS) as SoundName[]
const tones = (name: SoundName) => SOUNDS[name].filter((v): v is Tone => v.kind === 'tone')

describe('the sounds', () => {
  it('are all short, quiet and in a range every phone speaker can play', () => {
    for (const name of names) {
      expect(soundLength(SOUNDS[name]), name).toBeLessThanOrEqual(1)
      for (const v of SOUNDS[name]) {
        expect(v.gain, name).toBeGreaterThan(0)
        expect(v.gain, name).toBeLessThanOrEqual(0.4)
        expect(v.for, name).toBeGreaterThan(0)
        expect(v.at, name).toBeGreaterThanOrEqual(0)
        if (v.kind === 'tone') {
          for (const hz of [v.from, v.to ?? v.from]) {
            expect(hz, name).toBeGreaterThanOrEqual(60)
            expect(hz, name).toBeLessThanOrEqual(2000)
          }
        }
      }
    }
  })

  it('sends a chat reply going up, and announces a message with two rising notes', () => {
    const [send] = tones('send')
    expect(send.to).toBeGreaterThan(send.from)
    const [first, second] = tones('message')
    expect(second.from).toBeGreaterThan(first.from)
    expect(soundLength(SOUNDS.message)).toBeLessThan(soundLength(SOUNDS.approve))
  })

  it('keeps taps much shorter than the stamp', () => {
    expect(soundLength(SOUNDS.tap)).toBeLessThan(0.08)
    expect(soundLength(SOUNDS.flip)).toBeLessThan(0.08)
    expect(soundLength(SOUNDS.approve)).toBeGreaterThan(0.2)
  })

  it('starts approve and deny with the same stamp, then goes up for approve and down for deny', () => {
    expect(SOUNDS.approve[0].kind).toBe('noise')
    expect(SOUNDS.deny[0].kind).toBe('noise')
    const notes = (name: SoundName) => tones(name).filter((t) => t.at > 0).map((t) => t.from)
    const [a1, a2] = notes('approve')
    const [d1, d2] = notes('deny')
    expect(a2).toBeGreaterThan(a1)
    expect(d2).toBeLessThan(d1)
    // Approve is the brighter of the two.
    expect(a1).toBeGreaterThan(d1)
  })

  it('makes the match fanfare the longest sound, rising all the way', () => {
    for (const name of names) expect(soundLength(SOUNDS.match)).toBeGreaterThanOrEqual(soundLength(SOUNDS[name]))
    const pitches = tones('match').map((t) => t.from)
    expect(pitches).toEqual([...pitches].sort((x, y) => x - y))
  })
})
