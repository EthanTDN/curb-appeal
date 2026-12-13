// The game's sounds, described as data: a few short notes and noise bursts each. They are
// synthesised in the browser (player.ts), so there are no audio files to download or license.
//
// The signature sound is the rubber stamp: a soft thump as it hits the paper, then two notes
// going up for an approval or down for a denial.

/** One oscillator note. `to` slides the pitch from `from` over the note's length. */
export interface Tone {
  kind: 'tone'
  wave: 'sine' | 'triangle'
  /** Hz */
  from: number
  to?: number
  /** Seconds after the sound starts. */
  at: number
  /** Seconds. */
  for: number
  /** Loudest point, 0 to 1 (before the master volume). */
  gain: number
}

/** A burst of low-passed noise: the stamp hitting the paper. */
export interface Noise {
  kind: 'noise'
  at: number
  for: number
  gain: number
  /** Low-pass cutoff in Hz; lower is duller. */
  lowpass: number
}

export type Voice = Tone | Noise

export type SoundName = 'tap' | 'flip' | 'approve' | 'deny' | 'match' | 'dayOver' | 'success' | 'error' | 'undo' | 'send' | 'message'

const tone = (wave: Tone['wave'], from: number, at: number, length: number, gain: number, to?: number): Tone => ({ kind: 'tone', wave, from, to, at, for: length, gain })
const thump = (gain: number, lowpass: number): Voice[] => [
  { kind: 'noise', at: 0, for: 0.07, gain, lowpass },
  tone('sine', 140, 0, 0.09, gain, 70),
]

export const SOUNDS: Record<SoundName, Voice[]> = {
  // Any button: a small tick.
  tap: [tone('sine', 880, 0, 0.05, 0.12, 660)],
  // Next or previous photo.
  flip: [tone('sine', 1200, 0, 0.035, 0.08, 900)],
  // Stamp, then E5 up to G5: the middle of the chord a match goes on to play.
  approve: [...thump(0.34, 900), tone('triangle', 659.25, 0.05, 0.09, 0.16), tone('triangle', 783.99, 0.12, 0.15, 0.16)],
  // Stamp, then E4 down to B3.
  deny: [...thump(0.3, 700), tone('triangle', 329.63, 0.05, 0.09, 0.13), tone('triangle', 246.94, 0.12, 0.16, 0.13)],
  // C major arpeggio with a little shimmer on top.
  match: [
    tone('triangle', 523.25, 0, 0.16, 0.18),
    tone('triangle', 659.25, 0.09, 0.16, 0.18),
    tone('triangle', 783.99, 0.18, 0.16, 0.18),
    tone('triangle', 1046.5, 0.27, 0.42, 0.2),
    tone('sine', 1318.51, 0.36, 0.5, 0.08),
    tone('sine', 1567.98, 0.42, 0.5, 0.06),
  ],
  // The day's approvals or buildings have run out: two notes settling down.
  dayOver: [tone('sine', 523.25, 0, 0.22, 0.14), tone('sine', 392, 0.16, 0.34, 0.14)],
  // Saved, shared, signed in.
  success: [tone('triangle', 659.25, 0, 0.1, 0.14), tone('triangle', 987.77, 0.08, 0.2, 0.14)],
  // Something didn't work (wrong password, couldn't make the image).
  error: [tone('triangle', 196, 0, 0.12, 0.16), tone('triangle', 185, 0.1, 0.2, 0.16)],
  // A denied card coming back.
  undo: [tone('sine', 400, 0, 0.12, 0.12, 700)],
  // A reply sent in a chat: a quick blip going up.
  send: [tone('sine', 660, 0, 0.07, 0.11, 990)],
  // A chat message arriving: two soft notes, A5 then D6.
  message: [tone('sine', 880, 0, 0.08, 0.1), tone('sine', 1174.66, 0.07, 0.14, 0.1)],
}

/** How long a sound lasts, in seconds. */
export function soundLength(voices: Voice[]): number {
  return Math.max(0, ...voices.map((v) => v.at + v.for))
}
