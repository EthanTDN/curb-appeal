import { useState, type ReactNode } from 'react'
import { RARITIES, RARITY_LABEL } from '../data/schema'
import { DAILY_APPROVALS, DAILY_SEEN, MATCH_CHANCE } from '../game/game'
import { Dialog } from './Dialog'

interface Step {
  title: string
  body: string
  art: ReactNode
}

const STEPS: Step[] = [
  {
    title: 'Swipe right to approve',
    body: 'Every card is a San Diego building with a dating profile. Drag right or tap Approve if it’s your type, left to deny. Tap a card to read its full profile.',
    art: (
      <div className="intro-stamps" aria-hidden="true">
        <span className="intro-stamp is-deny">Denied</span>
        <span className="intro-stamp is-approve">Approved</span>
      </div>
    ),
  },
  {
    title: 'It has to approve you back',
    body: 'Approving gives you a chance at a match. Rare buildings and landmarks play hard to get. Make a dating profile and buildings that are your type or love your answers say yes more often.',
    art: (
      <ul className="intro-odds" aria-label="Chance of a match">
        {RARITIES.map((r) => (
          <li key={r} className={`rarity-${r}`}>
            <span>{RARITY_LABEL[r]}</span> <strong>{Math.round(MATCH_CHANCE[r] * 100)}%</strong>
          </li>
        ))}
      </ul>
    ),
  },
  {
    // The big number says how many approvals; the heading says what that means for swiping.
    title: 'Denying is free',
    body: `You get ${DAILY_APPROVALS} approvals a day, so save them for the buildings you really want. You can undo one denial a day. You’ll see up to ${DAILY_SEEN} buildings a day, and approvals refill at midnight. Swipe every day to build a streak.`,
    art: (
      <div className="intro-big" aria-hidden="true">
        <strong>{DAILY_APPROVALS}</strong>
        <span>approvals<br />a day</span>
      </div>
    ),
  },
]

/** Three short screens on the first visit. Skipping, Escape or finishing all count as seen. */
export function Intro({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0)
  const step = STEPS[i]
  const last = i === STEPS.length - 1
  return (
    <Dialog label="How to play" onClose={onDone} className="sheet intro">
      <div className="intro-art" key={i}>{step.art}</div>
      <div className="intro-body">
        <p className="intro-count">Step {i + 1} of {STEPS.length}</p>
        <h2 className="intro-title">{step.title}</h2>
        <p className="intro-text">{step.body}</p>
        <div className="intro-dots" aria-hidden="true">
          {STEPS.map((s, n) => <span key={s.title} className={n === i ? 'is-on' : undefined} />)}
        </div>
        <div className="intro-actions">
          {!last && <button type="button" className="btn" onClick={onDone}>Skip</button>}
          <button type="button" className="btn btn-primary" onClick={() => (last ? onDone() : setI(i + 1))}>
            {last ? 'Start swiping' : 'Next'}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
