// Plays the sounds in sounds.ts with the Web Audio API, and remembers whether the player
// has turned sound off. The audio context is only created when the first sound plays, which
// is always inside a tap or key press, as phones require.
import type { KeyValue } from '../game/storage'
import { SOUNDS, type SoundName, type Voice } from './sounds'

export const SOUND_KEY = 'curb-appeal:sound'
/** Overall volume. Every sound is quiet on purpose: this is a game people play around others. */
export const MASTER_GAIN = 0.7

export interface SoundPlayer {
  play(name: SoundName): void
  enabled(): boolean
  setEnabled(on: boolean): void
  /** Get the audio system ready on the first tap, so the first sound isn't late. */
  unlock(): void
}

/** The parts of the Web Audio API this file uses, so tests can pass a fake. */
export type AudioCtx = Pick<
  AudioContext,
  'currentTime' | 'state' | 'sampleRate' | 'destination' | 'resume' | 'createOscillator' | 'createGain' | 'createBufferSource' | 'createBiquadFilter' | 'createBuffer'
>

export function browserAudio(): AudioCtx | null {
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  try {
    return new Ctor()
  } catch {
    return null
  }
}

export function soundSetting(kv: KeyValue): boolean {
  return kv.get(SOUND_KEY) !== 'off'
}

/** A player that never makes a sound, for tests and for browsers without Web Audio. */
export const SILENT: SoundPlayer = { play: () => {}, enabled: () => false, setEnabled: () => {}, unlock: () => {} }

export function createSoundPlayer({ kv, audio = browserAudio }: { kv: KeyValue; audio?: () => AudioCtx | null }): SoundPlayer {
  let on = soundSetting(kv)
  let ctx: AudioCtx | null | undefined // undefined: not asked for yet; null: not available
  let master: GainNode | null = null
  let noise: AudioBuffer | null = null

  const ready = (): AudioCtx | null => {
    if (ctx === undefined) {
      ctx = audio()
      if (ctx) {
        master = ctx.createGain()
        master.gain.value = MASTER_GAIN
        master.connect(ctx.destination)
      }
    }
    // Phones suspend audio until a tap, and again when the page goes to the background.
    if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => {})
    return ctx
  }

  const noiseBuffer = (c: AudioCtx): AudioBuffer => {
    if (!noise) {
      noise = c.createBuffer(1, Math.floor(c.sampleRate * 0.25), c.sampleRate)
      const data = noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    }
    return noise
  }

  const schedule = (c: AudioCtx, out: GainNode, v: Voice, t0: number) => {
    const start = t0 + v.at
    const end = start + v.for
    // A fast attack and a smooth fall to silence, so nothing clicks.
    const env = c.createGain()
    env.gain.setValueAtTime(0.0001, start)
    env.gain.linearRampToValueAtTime(v.gain, start + Math.min(0.008, v.for / 4))
    env.gain.exponentialRampToValueAtTime(0.0001, end)
    env.connect(out)
    if (v.kind === 'tone') {
      const osc = c.createOscillator()
      osc.type = v.wave
      osc.frequency.setValueAtTime(v.from, start)
      if (v.to) osc.frequency.exponentialRampToValueAtTime(v.to, end)
      osc.connect(env)
      osc.start(start)
      osc.stop(end + 0.02)
    } else {
      const src = c.createBufferSource()
      src.buffer = noiseBuffer(c)
      const filter = c.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = v.lowpass
      src.connect(filter)
      filter.connect(env)
      src.start(start)
      src.stop(end + 0.02)
    }
  }

  return {
    play(name) {
      if (!on) return
      try {
        const c = ready()
        if (!c || !master) return
        const t0 = c.currentTime + 0.005
        for (const v of SOUNDS[name]) schedule(c, master, v, t0)
      } catch {
        // Sound is a nicety: a browser that refuses is treated like one that is muted.
      }
    },
    enabled: () => on,
    setEnabled(next) {
      on = next
      if (next) kv.remove(SOUND_KEY)
      else kv.set(SOUND_KEY, 'off')
    },
    unlock() {
      if (!on) return
      try {
        ready()
      } catch {
        // see play()
      }
    },
  }
}
