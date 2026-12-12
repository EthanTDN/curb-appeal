// How the cards move, as pure functions so the motion rules can be tested.
import type { Direction } from '../game/game'

export const THRESHOLD = 110 // px of horizontal drag that counts as a decision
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

/** A short buzz on decisions, where the device supports it (Android browsers; not iOS Safari). */
export function buzz(direction: Direction): void {
  try {
    navigator.vibrate?.(direction === 'approve' ? [14, 40, 14] : 10)
  } catch {
    // some browsers throw when vibration isn't allowed; it's only a nicety
  }
}
