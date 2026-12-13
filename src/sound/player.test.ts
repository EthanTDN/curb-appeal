import { describe, expect, it, vi } from 'vitest'
import { memoryStorage } from '../game/storage'
import { fakeAudio } from './fakeAudio'
import { MASTER_GAIN, SOUND_KEY, createSoundPlayer, soundSetting } from './player'
import { SOUNDS } from './sounds'

describe('the sound player', () => {
  it('does not touch the audio system until the first sound', () => {
    const audio = vi.fn(() => fakeAudio().ctx)
    const player = createSoundPlayer({ kv: memoryStorage(), audio })
    expect(audio).not.toHaveBeenCalled()
    player.play('tap')
    player.play('tap')
    expect(audio).toHaveBeenCalledTimes(1)
  })

  it('schedules every note and noise burst of a sound, slightly in the future', () => {
    const fake = fakeAudio()
    createSoundPlayer({ kv: memoryStorage(), audio: () => fake.ctx }).play('approve')
    const tones = SOUNDS.approve.filter((v) => v.kind === 'tone')
    expect(fake.oscillators).toHaveLength(tones.length)
    expect(fake.noises).toHaveLength(SOUNDS.approve.length - tones.length)
    const starts = fake.oscillators.map((o) => o.start.mock.calls[0][0] as number)
    expect(Math.min(...starts)).toBeGreaterThan(10) // after the context's current time
    expect(starts).toEqual(tones.map((t) => 10.005 + t.at))
    // every voice gets its own envelope, plus the one master volume
    expect(fake.gains).toHaveLength(SOUNDS.approve.length + 1)
    expect(fake.gains[0].gain.value).toBe(MASTER_GAIN)
  })

  it('slides the pitch only for notes that ask for it', () => {
    const fake = fakeAudio()
    const player = createSoundPlayer({ kv: memoryStorage(), audio: () => fake.ctx })
    player.play('tap') // slides down
    expect(fake.oscillators[0].frequency.exponentialRampToValueAtTime).toHaveBeenCalledTimes(1)
    player.play('success') // two steady notes
    expect(fake.oscillators[1].frequency.exponentialRampToValueAtTime).not.toHaveBeenCalled()
  })

  it('is on by default, and turning it off is remembered', () => {
    const kv = memoryStorage()
    const fake = fakeAudio()
    const player = createSoundPlayer({ kv, audio: () => fake.ctx })
    expect(player.enabled()).toBe(true)
    player.setEnabled(false)
    expect(kv.get(SOUND_KEY)).toBe('off')
    expect(soundSetting(kv)).toBe(false)
    player.play('match')
    expect(fake.oscillators).toHaveLength(0)

    const next = createSoundPlayer({ kv, audio: () => fake.ctx })
    expect(next.enabled()).toBe(false)
    next.setEnabled(true)
    expect(kv.get(SOUND_KEY)).toBeNull()
    next.play('tap')
    expect(fake.oscillators).toHaveLength(1)
  })

  it('wakes a suspended audio system on the first tap', () => {
    const fake = fakeAudio('suspended')
    const player = createSoundPlayer({ kv: memoryStorage(), audio: () => fake.ctx })
    player.unlock()
    expect(fake.raw.resume).toHaveBeenCalledTimes(1)
    expect(fake.oscillators).toHaveLength(0)
  })

  it('leaves the audio system alone while sound is off', () => {
    const audio = vi.fn(() => fakeAudio().ctx)
    const player = createSoundPlayer({ kv: memoryStorage({ [SOUND_KEY]: 'off' }), audio })
    player.unlock()
    player.play('approve')
    expect(audio).not.toHaveBeenCalled()
  })

  it('stays quiet, without errors, where the browser has no audio or refuses', () => {
    const none = createSoundPlayer({ kv: memoryStorage(), audio: () => null })
    expect(() => none.play('approve')).not.toThrow()
    const broken = createSoundPlayer({ kv: memoryStorage(), audio: () => { throw new Error('not allowed') } })
    expect(() => broken.play('approve')).not.toThrow()
    expect(() => broken.unlock()).not.toThrow()
  })
})
