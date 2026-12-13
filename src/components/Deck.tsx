import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { Building } from '../data/schema'
import type { Direction } from '../game/game'
import { useSound } from '../sound/SoundContext'
import { ProfileCard } from './ProfileCard'
import { FLY_MS, buzz, cardMotion, releaseDecision, releaseSpeed, type DragSample } from './swipeFeel'

export function prefersReducedMotion(): boolean {
  return typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

interface Props {
  cards: Building[]
  onDecide: (building: Building, direction: Direction) => void
  onOpen: (building: Building) => void
  /** Which of today's buildings the top card is, e.g. 12 of 40. */
  position?: { n: number; of: number }
  /** Offered right after a denial, once a day: brings that building back. */
  undo?: SecondThoughts
  /** Id of the building Undo just brought back, while it is on top again. */
  returned?: string | null
  /** Id of the building of the day, which wears a tag. */
  featured?: string | null
  /** Turn off the arrow-key shortcuts, e.g. while a dialog is open. */
  keysEnabled: boolean
  /** Show a player who has never swiped that the card moves: it leans each way once. */
  hint?: boolean
}

/** The last denial, which can be taken back. */
export interface SecondThoughts {
  /** The denied building's name. */
  name: string
  onUndo: () => void
  /** Whether the Z key presses Undo too: off while a dialog is open. */
  keys?: boolean
}

/**
 * On a computer, Z (or Ctrl+Z, or Cmd+Z) presses Undo. `paused` turns it off for a moment,
 * e.g. while a card is still flying away.
 */
export function useUndoKey(undo: SecondThoughts | undefined, paused = false) {
  const sound = useSound()
  useEffect(() => {
    if (!undo?.keys || paused) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'z' || e.altKey || e.shiftKey || e.repeat) return
      const t = e.target
      if (t instanceof HTMLElement && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return
      e.preventDefault()
      sound.play('undo')
      undo.onUndo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
}

/** Which key presses Undo, shown only where there is likely to be a keyboard. */
export function UndoKeycap() {
  return <span className="keycap" aria-hidden="true">Z</span>
}

/** The curved arrow on every Undo button. */
export function UndoIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>
}

export function Deck({ cards, onDecide, onOpen, position, undo, returned = null, featured = null, keysEnabled, hint = false }: Props) {
  const [dx, setDx] = useState(0)
  const [dy, setDy] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [leaving, setLeaving] = useState<Direction | null>(null)
  // The hint stops for good the moment the player touches the card or decides.
  const [touched, setTouched] = useState(false)
  const start = useRef<{ x: number; y: number } | null>(null)
  // The last few places the finger has been, to tell a flick from a slow drag.
  const trail = useRef<DragSample[]>([])
  const sound = useSound()
  const top = cards[0]
  const next = cards[1]
  const isBack = !!top && top.id === returned
  // Undo's button is gone once it's pressed; keyboard focus moves to the card's buttons
  // instead of being dropped. "Full profile" is the one that can't decide anything by accident.
  const info = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (isBack) info.current?.focus({ preventScroll: true })
  }, [isBack])
  useUndoKey(undo, !!leaving || isBack)

  const decide = (direction: Direction) => {
    if (!top || leaving) return
    setTouched(true)
    buzz(direction)
    sound.play(direction)
    if (prefersReducedMotion()) {
      onDecide(top, direction)
      return
    }
    setLeaving(direction)
    window.setTimeout(() => {
      onDecide(top, direction)
      setLeaving(null)
      setDx(0)
      setDy(0)
    }, FLY_MS)
  }

  useEffect(() => {
    if (!keysEnabled) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') decide('approve')
      if (e.key === 'ArrowLeft') decide('deny')
      // Up opens the full profile (Escape closes it). Not while a card is flying away, and a
      // held key opens it once.
      if (e.key === 'ArrowUp' && top && !leaving && !e.repeat) {
        e.preventDefault()
        sound.play('tap')
        onOpen(top)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (leaving) return
    setTouched(true)
    start.current = { x: e.clientX, y: e.clientY }
    trail.current = [{ t: e.timeStamp, x: e.clientX }]
    setDragging(true)
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!start.current) return
    setDx(e.clientX - start.current.x)
    setDy(e.clientY - start.current.y)
    trail.current = [...trail.current.slice(-7), { t: e.timeStamp, x: e.clientX }]
  }
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (!start.current) return
    start.current = null
    setDragging(false)
    // A drag the phone took over (pointercancel) is never a flick.
    const speed = e.type === 'pointerup' ? releaseSpeed(trail.current, e.timeStamp) : 0
    const decision = releaseDecision(dx, speed, dy)
    if (decision) decide(decision)
    else {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6 && top) {
        sound.play('tap')
        onOpen(top)
      }
      setDx(0)
      setDy(0)
    }
  }

  const motion = cardMotion(dx, dy, dragging, leaving, prefersReducedMotion())

  return (
    <section className="deck" aria-labelledby="deck-title">
      {/* The page's main heading, for screen readers; each card's name is a heading under it. */}
      <h1 id="deck-title" className="visually-hidden">Buildings to swipe</h1>
      <div className="stack">
        {next && (
          <div className="slot slot-next" aria-hidden="true" key={next.id} style={motion.next}>
            <ProfileCard building={next} featured={next.id === featured} />
          </div>
        )}
        {top && (
          <div
            className={`slot slot-top${hint && !touched ? ' is-hinting' : ''}${isBack ? ' is-returning' : ''}`}
            key={top.id}
            style={motion.top}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          >
            <ProfileCard building={top} featured={top.id === featured} />
            <span className="stamp stamp-approve" style={{ opacity: Math.max(0, motion.lean) }} aria-hidden="true">Approved</span>
            <span className="stamp stamp-deny" style={{ opacity: Math.max(0, -motion.lean) }} aria-hidden="true">Denied</span>
          </div>
        )}
      </div>

      {/* One line, the same height whatever it says, so the card above never jumps. */}
      <div className="deck-line">
        {isBack ? (
          <p className="deck-count">Back on top. That was today's undo.</p>
        ) : (
          position && <p className="deck-count">Building {position.n} of {position.of} today.{undo ? '' : ' Denying is free.'}</p>
        )}
        {undo && !isBack && !leaving && (
          <button type="button" className="undo" data-sound="undo" onClick={undo.onUndo} aria-label={`Undo denying ${undo.name}. You get one undo a day.`}>
            <UndoIcon />
            Undo
            <UndoKeycap />
          </button>
        )}
      </div>

      <div className="actions">
        <button type="button" className="act act-deny" data-sound="none" onClick={() => decide('deny')} aria-label={`Deny ${top?.name ?? ''}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          Deny
          <span className="keycap" aria-hidden="true">←</span>
        </button>
        <button type="button" className="act act-info" ref={info} onClick={() => top && onOpen(top)}>
          Full profile
          <span className="keycap" aria-hidden="true">↑</span>
        </button>
        <button type="button" className="act act-approve" data-sound="none" onClick={() => decide('approve')} aria-label={`Approve ${top?.name ?? ''}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          Approve
          <span className="keycap" aria-hidden="true">→</span>
        </button>
      </div>
    </section>
  )
}
