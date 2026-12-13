import { useState } from 'react'
import type { Building } from '../data/schema'
import { RARITY_LABEL, STATUS_LABEL } from '../data/schema'
import { Dialog } from './Dialog'
import { PhotoCarousel } from './PhotoCarousel'
import { DayTag } from './ProfileCard'
import { LINK_MESSAGE, shareLink, type LinkOutcome } from '../share/share'
import type { ChatStatus } from '../game/chatLog'

const CHAT_LABEL: Record<ChatStatus, string> = {
  new: 'Read their message',
  open: 'Continue your chat',
  waiting: 'See your chat',
  over: 'See your chat',
}

function statRows(b: Building): [string, string][] {
  const s = b.stats
  const n = (v: number) => v.toLocaleString()
  const rows: [string, string | undefined][] = [
    ['Status', STATUS_LABEL[b.status]],
    ['Stories', n(s.stories)],
    ['Height', s.heightFt ? `${n(s.heightFt)} ft` : undefined],
    ['Homes', s.homes ? n(s.homes) : undefined],
    ['Affordable homes', s.affordableHomes ? n(s.affordableHomes) : undefined],
    ['Commercial space', s.commercialSqft ? `${n(s.commercialSqft)} sq ft` : undefined],
    ['Parking spaces', s.parkingSpaces !== undefined ? n(s.parkingSpaces) : undefined],
    [b.status === 'complete' ? 'Built' : 'Expected', s.year ? String(s.year) : undefined],
    ['Architect', b.architect],
    ['Developer', b.developer],
    ['Rarity', RARITY_LABEL[b.rarity]],
  ]
  return rows.filter((r): r is [string, string] => r[1] !== undefined)
}

export function ProfileSheet({ building, matched, when = null, theirType = false, featured = false, link, chat, share = shareLink, onClose }: {
  building: Building
  matched: boolean
  /** When they matched, in words ("today", "Dec 3"), if that is known. */
  when?: string | null
  /** The building fits what the player's profile is looking for. */
  theirType?: boolean
  /** It is the building of the day. */
  featured?: boolean
  /** The web address that opens this profile; with one, the sheet offers to share it. */
  link?: string
  /** A matched building's chat: where it stands, and how to open it. */
  chat?: { status: ChatStatus; onOpen: () => void }
  share?: typeof shareLink
  onClose: () => void
}) {
  const [outcome, setOutcome] = useState<LinkOutcome | null>(null)
  return (
    <Dialog label={`${building.name} profile`} onClose={onClose} className="sheet">
      <div className="sheet-photo" data-land-use={building.landUse}>
        <PhotoCarousel building={building} />
        <button type="button" className="close" onClick={onClose} aria-label="Close profile">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <div className="sheet-body">
        <h2 className="building-name">{building.name}</h2>
        <p className="building-meta">{building.neighborhood}{matched && (when ? `, matched ${when}` : ', in your portfolio')}</p>
        {featured && <p className="day-line"><DayTag className="is-inline" /> First in everyone's deck today.</p>}
        {theirType && (
          <p className="their-type">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 14s-5.5-3.4-5.5-7.2A3 3 0 0 1 8 5a3 3 0 0 1 5.5 1.8C13.5 10.6 8 14 8 14Z" /></svg>
            You’re their type, so they’re a little more likely to approve you back.
          </p>
        )}
        {matched && chat && (
          <button type="button" className="btn chat-open" onClick={chat.onOpen}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5h16v10H10l-4.5 3.5v-3.5H4Z" /></svg>
            {CHAT_LABEL[chat.status]}
            {chat.status === 'new' && <span className="unread-dot"><span className="visually-hidden">, unread</span></span>}
          </button>
        )}
        {building.placeholder && (
          <p className="sample-note">This is a made-up sample building. Real BuildSD projects are coming soon.</p>
        )}
        <p className="bio bio-large">{building.bio}</p>
        {building.prompts.map((p) => (
          <div className="prompt" key={p.question}>
            <p className="prompt-q">{p.question}</p>
            <p className="prompt-a">{p.answer}</p>
          </div>
        ))}
        <h3 className="sheet-section">The specs</h3>
        <dl className="spec-table">
          {statRows(building).map(([k, v]) => (
            <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
          ))}
        </dl>
        <p className="address">{building.address}</p>
        {building.photos.map((p) => <p className="credit" key={p.src}>Photo: {p.credit}</p>)}
        {building.placeholder ? (
          <p className="article-link is-disabled">The BuildSD story will be linked here</p>
        ) : (
          <a className="article-link" href={building.articleUrl} target="_blank" rel="noreferrer">Read the BuildSD story</a>
        )}
        {link && (
          <div className="sheet-share">
            <button type="button" className="btn" onClick={async () => setOutcome(await share(building, link))}>
              Share this building
            </button>
            <p className="share-status" role="status">{outcome ? LINK_MESSAGE[outcome] : ''}</p>
          </div>
        )}
      </div>
    </Dialog>
  )
}
