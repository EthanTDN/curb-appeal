// How the cards move, as pure functions so the motion rules can be tested.
import type { Direction } from '../game/game'

export const THRESHOLD = 110 // px of horizontal drag that counts as a decision
export const FLICK_SPEED = 0.5 // px per ms: a flick this quick decides even short of the threshold
export const FLICK_MIN = 36 // px: but a twitch is not a flick
export const FLY_MS = 240
export const SPRING = 'cubic-bezier(0.2, 1.5, 0.4, 1)' // overshoots a little, then settles
const FLY_X = 640

export interface CardMotion {
  top: { transform: string; transition: string }
  next: { transform: string; transition: string }
  /** -1 (fully denied) .. 1 (fully approved), drives the stamps */
  lean: number
}

export function cardMotion(dx: number, dy: number, dragging: boolean, leaving: Direction | null, reduced: boolean): CardMotion {
  const x = leaving === 'approve' ? FLY_X : leaving === 'deny' ? -FLY_X : dx
  const lean = Math.max(-1, Math.min(1, x / THRESHOLD))
  const progress = leaving ? 1 : Math.min(1, Math.abs(dx) / THRESHOLD)
  const scale = 0.96 + 0.04 * progress
  const lift = 10 * (1 - progress)

  const topTransition = reduced || dragging ? 'none' : leaving ? `transform ${FLY_MS}ms ease-in` : `transform 320ms ${SPRING}`
  const nextTransition = reduced || dragging ? 'none' : `transform ${FLY_MS}ms ease-out`

  return {
    top: {
      transform: `translate(${x}px, ${leaving ? dy + 40 : dy * 0.3}px) rotate(${x / 18}deg)`,
      transition: topTransition,
    },
    next: { transform: `translateY(${lift}px) scale(${scale})`, transition: nextTransition },
    lean,
  }
}

export interface DragSample {
  /** When, in ms. */
  t: number
  x: number
}

/** How fast the card was moving sideways when it was let go, in px per ms (0 if the finger had come to rest). */
export function releaseSpeed(samples: readonly DragSample[], now: number, within = 100): number {
  const recent = samples.filter((s) => now - s.t <= within)
  if (recent.length < 2) return 0
  const first = recent[0]
  const last = recent[recent.length - 1]
  return last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0
}

/**
 * What letting go of the card decides. Far enough to one side decides, and so does a quick flick
 * that way from closer in. Flicking it back toward the middle is a change of mind: nothing is decided.
 */
export function releaseDecision(dx: number, speed: number, dy = 0): Direction | null {
  const way: Direction = dx > 0 ? 'approve' : 'deny'
  const quick = Math.abs(speed) >= FLICK_SPEED
  const sameWay = speed !== 0 && Math.sign(speed) === Math.sign(dx)
  if (Math.abs(dx) > THRESHOLD) return quick && !sameWay ? null : way
  // A flick has to be mostly sideways: a quick stroke down the card is not a decision.
  return quick && sameWay && Math.abs(dx) >= FLICK_MIN && Math.abs(dx) > Math.abs(dy) ? way : null
}

/** A short buzz on decisions, where the device supports it (Android browsers; not iOS Safari). */
export function buzz(direction: Direction): void {
  try {
    navigator.vibrate?.(direction === 'approve' ? [14, 40, 14] : 10)
  } catch {
    // some browsers throw when vibration isn't allowed; it's only a nicety
  }
}
