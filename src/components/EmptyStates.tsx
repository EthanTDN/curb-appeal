import { useEffect, useState } from 'react'
import { DAILY_SEEN, formatCountdown, msUntilReset, type DayEnd } from '../game/game'

/** Shown when today's swiping is over: out of approvals, or shown the daily number of buildings. */
export function DayOver({ reason, approvalsLeft, now, onPortfolio, onLeaderboards }: {
  reason: DayEnd
  approvalsLeft: number
  now: () => Date
  onPortfolio: () => void
  /** Left out where this build has no API. */
  onLeaderboards?: () => void
}) {
  const [left, setLeft] = useState(() => msUntilReset(now()))
  useEffect(() => {
    const t = window.setInterval(() => setLeft(msUntilReset(now())), 15000)
    return () => window.clearInterval(t)
  }, [now])
  const countdown = <strong>{formatCountdown(left)}</strong>
  return (
    <section className="empty">
      {reason === 'out-of-approvals' ? (
        <>
          <h1 className="empty-big">That's all your approvals for today</h1>
          <p className="empty-text">New approvals in {countdown}, at midnight.</p>
        </>
      ) : (
        <>
          <h1 className="empty-big">You've seen today's {DAILY_SEEN} buildings</h1>
          <p className="empty-text">
            More buildings in {countdown}, at midnight.
            {approvalsLeft > 0 && ` You had ${approvalsLeft} ${approvalsLeft === 1 ? 'approval' : 'approvals'} left. They don't carry over, so be a little bolder tomorrow.`}
          </p>
        </>
      )}
      <div className="empty-actions">
        <button type="button" className="btn btn-primary" onClick={onPortfolio}>See your portfolio</button>
        {onLeaderboards && <button type="button" className="btn" onClick={onLeaderboards}>See the leaderboards</button>}
      </div>
    </section>
  )
}

export function AllCaughtUp({ onPortfolio, onLeaderboards }: { onPortfolio: () => void; onLeaderboards?: () => void }) {
  return (
    <section className="empty">
      <h1 className="empty-big">You've seen every building for today</h1>
      <p className="empty-text">Buildings you didn't match with come back tomorrow, and new ones get added as BuildSD covers them.</p>
      <div className="empty-actions">
        <button type="button" className="btn btn-primary" onClick={onPortfolio}>See your portfolio</button>
        {onLeaderboards && <button type="button" className="btn" onClick={onLeaderboards}>See the leaderboards</button>}
      </div>
    </section>
  )
}
