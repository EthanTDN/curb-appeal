import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { Building } from '../data/schema'
import type { Direction } from '../game/game'
import { ProfileCard } from './ProfileCard'

const THRESHOLD = 110 // px of horizontal drag that counts as a decision
const FLY_MS = 240

export function prefersReducedMotion(): boolean {
  return typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

interface Props {
  cards: Building[]
  onDecide: (building: Building, direction: Direction) => void
  onOpen: (building: Building) => void
  /** Turn off the arrow-key shortcuts, e.g. while a dialog is open. */
  keysEnabled: boolean
}

export function Deck({ cards, onDecide, onOpen, keysEnabled }: Props) {
  const [dx, setDx] = useState(0)
  const [dy, setDy] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [leaving, setLeaving] = useState<Direction | null>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const top = cards[0]
  const next = cards[1]

  const decide = (direction: Direction) => {
    if (!top || leaving) return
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
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (leaving) return
    start.current = { x: e.clientX, y: e.clientY }
    setDragging(true)
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!start.current) return
    setDx(e.clientX - start.current.x)
    setDy(e.clientY - start.current.y)
  }
  const up = () => {
    if (!start.current) return
    start.current = null
    setDragging(false)
    if (Math.abs(dx) > THRESHOLD) decide(dx > 0 ? 'approve' : 'deny')
    else {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6 && top) onOpen(top)
      setDx(0)
      setDy(0)
    }
  }

  const flyX = leaving === 'approve' ? 640 : leaving === 'deny' ? -640 : dx
  const lean = Math.max(-1, Math.min(1, flyX / THRESHOLD))
  const style = {
    transform: `translate(${flyX}px, ${leaving ? dy + 40 : dy * 0.3}px) rotate(${flyX / 18}deg)`,
    transition: dragging ? 'none' : `transform ${FLY_MS}ms ease-out`,
  }

  return (
    <section className="deck" aria-label="Buildings to swipe">
      <div className="stack">
        {next && (
          <div className="slot slot-next" aria-hidden="true" key={next.id}>
            <ProfileCard building={next} />
          </div>
        )}
        {top && (
          <div
            className="slot slot-top"
            key={top.id}
            style={style}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          >
            <ProfileCard building={top} />
            <span className="stamp stamp-approve" style={{ opacity: Math.max(0, lean) }} aria-hidden="true">Approved</span>
            <span className="stamp stamp-deny" style={{ opacity: Math.max(0, -lean) }} aria-hidden="true">Denied</span>
          </div>
        )}
      </div>

      <div className="actions">
        <button type="button" className="act act-deny" onClick={() => decide('deny')} aria-label={`Deny ${top?.name ?? ''}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          Deny
        </button>
        <button type="button" className="act act-info" onClick={() => top && onOpen(top)}>
          Full profile
        </button>
        <button type="button" className="act act-approve" onClick={() => decide('approve')} aria-label={`Approve ${top?.name ?? ''}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          Approve
        </button>
      </div>
    </section>
  )
}
