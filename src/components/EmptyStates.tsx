import { useEffect, useState } from 'react'
import type { Building } from '../data/schema'
import { DAILY_SEEN, formatCountdown, msUntilReset, streakMilestone, type DayEnd, type DaySummary } from '../game/game'
import { UndoIcon, UndoKeycap, useUndoKey, type SecondThoughts } from './Deck'
import { BuildingArt } from './BuildingArt'
import { InstallTip, type InstallOffer } from './InstallHint'
import { displayAddress } from '../share/link'
import { OUTCOME_MESSAGE, shareStreak, type ShareOutcome } from '../share/share'
import { useSound } from '../sound/SoundContext'
import { retryImport } from '../retryImport'

type InstallTipProps = InstallOffer & { onHide: () => void }

/** How many of today's matches get a picture before the rest are counted as "+3". */
const MATCHES_SHOWN = 5

/** The code that draws the share image, fetched when someone first shares (afresh after a failure: retryImport.ts). */
const streakCard = retryImport(() => import('../share/streakCard'))

interface TodayProps {
  /** What the player did today. */
  summary: DaySummary
  buildings: readonly Building[]
  /** The streak including today, or 0 when there is none or today hasn't counted towards it yet. */
  streak: number
  onOpen: (b: Building) => void
  /** The game's address, passed on with a shared streak milestone. */
  link?: string
  /** How a streak milestone is shared; tests stand in their own. */
  share?: typeof shareStreak
}

/** "Share" beside a streak milestone: an image of the day count and the milestone's words. */
function ShareMilestone({ days, words, link, share }: { days: number; words: string; link?: string; share: typeof shareStreak }) {
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null)
  const sound = useSound()
  const onShare = async () => {
    setBusy(true)
    const address = link ? displayAddress(link) : ''
    // The code that draws the image loads when someone first shares, not with the game.
    const result = await share(days, words, () => streakCard().then((m) => m.makeStreakImage({ days, words, address })), link)
    setOutcome(result)
    setBusy(false)
    if (result === 'failed') sound.play('error')
    else if (result !== 'cancelled') sound.play('success')
  }
  return (
    <>
      <button type="button" className="btn btn-small streak-share" onClick={onShare} disabled={busy} aria-label={busy ? undefined : `Share your ${days}-day streak`}>
        {busy ? 'Making image…' : 'Share'}
      </button>
      <p className="share-status" role="status">{outcome ? OUTCOME_MESSAGE[outcome] : ''}</p>
    </>
  )
}

/** Today's numbers, the buildings matched today, and the streak. */
function Today({ summary, buildings, streak, onOpen, link, share = shareStreak }: TodayProps) {
  const milestone = streakMilestone(streak)
  const matched = summary.matched.flatMap((id) => buildings.find((b) => b.id === id) ?? [])
  const more = matched.length - MATCHES_SHOWN
  return (
    <>
      <section className="day" aria-labelledby="day-title">
        <h2 id="day-title" className="day-title">Today</h2>
        <dl className="stat-strip day-stats">
          <div><dt>approved</dt><dd>{summary.approved}</dd></div>
          <div><dt>denied</dt><dd>{summary.denied}</dd></div>
          <div><dt>{matched.length === 1 ? 'match' : 'matches'}</dt><dd>{matched.length}</dd></div>
        </dl>
        {matched.length > 0 && (
          <ul className="day-matches" aria-label="Today's matches">
            {matched.slice(0, MATCHES_SHOWN).map((b) => (
              <li key={b.id}>
                <button type="button" className="day-match" data-land-use={b.landUse} onClick={() => onOpen(b)} aria-label={b.name}>
                  <BuildingArt building={b} decorative />
                </button>
              </li>
            ))}
            {more > 0 && <li className="day-more">+{more}<span className="visually-hidden"> more</span></li>}
          </ul>
        )}
      </section>
      {streak > 0 && (
        <div className={`day-streak${milestone ? ' is-milestone' : ''}`}>
          <svg viewBox="0 0 12 14" aria-hidden="true"><path d="M6 .8c.4 2.3 2 3.4 3.2 5A4.6 4.6 0 0 1 6 13.2a4.6 4.6 0 0 1-3.2-7.9c.2 1.3.8 2 1.6 2.4C4 5.5 4.6 2.6 6 .8Z" /></svg>
          <p className="day-streak-text">
            <strong>{milestone ? `${streak} days in a row: ${milestone}.` : `${streak}-day streak.`}</strong>
            {' '}Swipe tomorrow to make it {streak + 1}.
          </p>
          {milestone && <ShareMilestone days={streak} words={milestone} link={link} share={share} />}
        </div>
      )}
    </>
  )
}

function Actions({ onPortfolio, onLeaderboards, undo }: { onPortfolio: () => void; onLeaderboards?: () => void; undo?: SecondThoughts }) {
  useUndoKey(undo)
  return (
    <div className="empty-actions">
      <button type="button" className="btn btn-primary" onClick={onPortfolio}>See your portfolio</button>
      {onLeaderboards && <button type="button" className="text-button" onClick={onLeaderboards}>See the leaderboards</button>}
      {undo && (
        <button type="button" className="undo" data-sound="undo" onClick={undo.onUndo} aria-label={`Undo denying ${undo.name}. You get one undo a day.`}>
          <UndoIcon />
          Undo denying {undo.name}
          <UndoKeycap />
        </button>
      )}
    </div>
  )
}

/** Shown when today's swiping is over: out of approvals, or shown the daily number of buildings. */
export function DayOver({ reason, approvalsLeft, now, onPortfolio, onLeaderboards, undo, install, ...today }: TodayProps & {
  reason: DayEnd
  approvalsLeft: number
  now: () => Date
  onPortfolio: () => void
  /** Left out where this build has no API. */
  onLeaderboards?: () => void
  /** The day's last building was denied and today's undo is unused: it can come back. */
  undo?: SecondThoughts
  /** A tip to install the game, until the player hides it. */
  install?: InstallTipProps
}) {
  const [left, setLeft] = useState(() => msUntilReset(now()))
  useEffect(() => {
    const t = window.setInterval(() => setLeft(msUntilReset(now())), 15000)
    return () => window.clearInterval(t)
  }, [now])
  const countdown = <strong>{formatCountdown(left)}</strong>
  return (
    <section className="empty day-over">
      <span className="closed-stamp" aria-hidden="true">Closed for today</span>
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
      <Today {...today} />
      <Actions onPortfolio={onPortfolio} onLeaderboards={onLeaderboards} undo={undo} />
      {install && <InstallTip {...install} />}
    </section>
  )
}

export function AllCaughtUp({ onPortfolio, onLeaderboards, undo, install, ...today }: TodayProps & { onPortfolio: () => void; onLeaderboards?: () => void; undo?: SecondThoughts; install?: InstallTipProps }) {
  return (
    <section className="empty day-over">
      <span className="closed-stamp" aria-hidden="true">Closed for today</span>
      <h1 className="empty-big">You've seen every building for today</h1>
      <p className="empty-text">Buildings you didn't match with come back tomorrow, and new ones get added as BuildSD covers them.</p>
      <Today {...today} />
      <Actions onPortfolio={onPortfolio} onLeaderboards={onLeaderboards} undo={undo} />
      {install && <InstallTip {...install} />}
    </section>
  )
}
