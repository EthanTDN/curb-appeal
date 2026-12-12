import { useEffect, useState } from 'react'
import { formatCountdown, msUntilReset } from '../game/game'

export function OutOfSwipes({ now, onPortfolio }: { now: () => Date; onPortfolio: () => void }) {
  const [left, setLeft] = useState(() => msUntilReset(now()))
  useEffect(() => {
    const t = window.setInterval(() => setLeft(msUntilReset(now())), 15000)
    return () => window.clearInterval(t)
  }, [now])
  return (
    <section className="empty">
      <h1 className="empty-big">That's all your swipes for today</h1>
      <p className="empty-text">New swipes in <strong>{formatCountdown(left)}</strong>, at midnight.</p>
      <button type="button" className="btn btn-primary" onClick={onPortfolio}>See your portfolio</button>
    </section>
  )
}

export function AllCaughtUp({ onPortfolio }: { onPortfolio: () => void }) {
  return (
    <section className="empty">
      <h1 className="empty-big">You've seen every building for today</h1>
      <p className="empty-text">Buildings you didn't match with come back tomorrow, and new ones get added as BuildSD covers them.</p>
      <button type="button" className="btn btn-primary" onClick={onPortfolio}>See your portfolio</button>
    </section>
  )
}
