import { useRef, useState, type CSSProperties } from 'react'
import type { Building, Rarity } from '../data/schema'
import { RARITY_LABEL } from '../data/schema'
import type { PlayerProfile } from '../game/profile'
import { reactionLine } from '../game/reaction'
import { OUTCOME_MESSAGE, shareMatch, type ShareOutcome } from '../share/share'
import { useSound } from '../sound/SoundContext'
import { Dialog } from './Dialog'
import { BuildingArt } from './BuildingArt'
import { DayTag } from './ProfileCard'
import { retryImport } from '../retryImport'

/** The code that draws the share image, fetched when someone first shares. */
const shareCard = retryImport(() => import('../share/shareCard'))

/** Rarer finds get a bigger shower of confetti. */
const CONFETTI: Record<Rarity, number> = { common: 12, uncommon: 16, rare: 22, landmark: 30 }
const PAPER = ['residential', 'mixed-use', 'commercial', 'civic', 'healthcare', 'park']

/** Paper scraps in the land-use colours. Decoration only: hidden from screen readers and still under reduced motion. */
function Confetti({ pieces }: { pieces: number }) {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: pieces }, (_, i) => (
        <i
          key={i}
          style={{
            left: `${(i * 61 + 7) % 100}%`,
            '--c': `var(--${PAPER[i % PAPER.length]})`,
            '--delay': `${140 + ((i * 53) % 9) * 40}ms`,
            '--time': `${950 + (i % 4) * 160}ms`,
            '--turn': `${(i % 2 ? 1 : -1) * (280 + ((i * 37) % 300))}deg`,
            '--drift': `${((i * 29) % 60) - 30}px`,
          } as CSSProperties}
        />
      ))}
    </div>
  )
}

export function MatchScreen({ building, player = null, link, ofTheDay = false, onKeepSwiping, onPortfolio, onChat, share = shareMatch }: {
  building: Building
  /** The player's dating profile, if they have one: the building has something to say about it. */
  player?: PlayerProfile | null
  /** The web address that opens this building's profile; it goes out with the shared image. */
  link?: string
  /** This is today's building of the day: the screen, the shared image and its text say so. */
  ofTheDay?: boolean
  onKeepSwiping: () => void
  onPortfolio: () => void
  /** Opens the chat: the building has already sent its first message. */
  onChat?: () => void
  /** Injected in tests. */
  share?: typeof shareMatch
}) {
  const reaction = reactionLine(building, player)
  const art = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null)
  const sound = useSound()

  const onShare = async () => {
    setBusy(true)
    // The code that draws the image loads when someone first shares, not with the game.
    const facade = art.current?.querySelector('svg') ?? null
    const result = await share(building, () => shareCard().then((m) => m.makeShareImage(building, facade, ofTheDay)), link, ofTheDay)
    setOutcome(result)
    setBusy(false)
    if (result === 'failed') sound.play('error')
    else if (result !== 'cancelled') sound.play('success')
  }

  return (
    <Dialog label="It's a match" onClose={onKeepSwiping} className="match">
      <Confetti pieces={CONFETTI[building.rarity]} />
      <div className="match-art" data-land-use={building.landUse} ref={art}>
        <BuildingArt building={building} keepDrawing />
        <span className="stamp stamp-approve stamp-static" aria-hidden="true">Approved</span>
        {ofTheDay && <DayTag />}
      </div>
      <h2 className="match-title">It's a match</h2>
      <p className="match-text">
        {building.name} approved you back. {RARITY_LABEL[building.rarity]} find, added to your portfolio.
      </p>
      {reaction && <p className="match-reaction">“{reaction}”</p>}
      <div className="match-actions">
        <button type="button" className="btn btn-primary" onClick={onKeepSwiping}>Keep swiping</button>
        <div className="match-row">
          {onChat && (
            <button type="button" className="btn chat-open" onClick={onChat}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5h16v10H10l-4.5 3.5v-3.5H4Z" /></svg>
              Say hi
            </button>
          )}
          <button type="button" className="btn" onClick={onShare} disabled={busy}>
            {busy ? 'Making image…' : 'Share'}
          </button>
          {!onChat && <button type="button" className="btn" onClick={onPortfolio}>See portfolio</button>}
        </div>
        <p className="share-status" role="status">{outcome ? OUTCOME_MESSAGE[outcome] : ''}</p>
        {onChat && <button type="button" className="link-btn match-portfolio" onClick={onPortfolio}>See portfolio</button>}
      </div>
    </Dialog>
  )
}
