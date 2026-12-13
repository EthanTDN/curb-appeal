import { vi } from 'vitest'
import type { AudioCtx } from './player'

/** A stand-in for the browser's audio context that records what was scheduled. */
export function fakeAudio(state: AudioContextState = 'running') {
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() })
  const oscillators: { type: string; frequency: ReturnType<typeof param>; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = []
  const noises: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = []
  const gains: { gain: ReturnType<typeof param> }[] = []
  const ctx = {
    currentTime: 10,
    state,
    sampleRate: 8000,
    destination: {},
    resume: vi.fn(() => Promise.resolve()),
    createOscillator: vi.fn(() => {
      const osc = { type: 'sine', frequency: param(), connect: vi.fn(), start: vi.fn(), stop: vi.fn() }
      oscillators.push(osc)
      return osc
    }),
    createGain: vi.fn(() => {
      const gain = { gain: param(), connect: vi.fn() }
      gains.push(gain)
      return gain
    }),
    createBufferSource: vi.fn(() => {
      const src = { buffer: null, connect: vi.fn(), start: vi.fn(), stop: vi.fn() }
      noises.push(src)
      return src
    }),
    createBiquadFilter: vi.fn(() => ({ type: 'lowpass', frequency: param(), connect: vi.fn() })),
    createBuffer: vi.fn((_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) })),
  }
  return { ctx: ctx as unknown as AudioCtx, raw: ctx, oscillators, noises, gains }
}
