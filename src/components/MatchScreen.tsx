import { useRef, useState } from 'react'
import type { Building } from '../data/schema'
import { RARITY_LABEL } from '../data/schema'
import { OUTCOME_MESSAGE, shareMatch, type ShareOutcome } from '../share/share'
import { makeShareImage } from '../share/shareCard'
import { useSound } from '../sound/SoundContext'
import { Dialog } from './Dialog'
import { Facade } from './Facade'

export function MatchScreen({ building, reaction, onKeepSwiping, onPortfolio, share = shareMatch }: {
  building: Building
  /** What the building says about the player's profile, if they have one. */
  reaction?: string | null
  onKeepSwiping: () => void
  onPortfolio: () => void
  /** Injected in tests. */
  share?: typeof shareMatch
}) {
  const art = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null)
  const sound = useSound()

  const onShare = async () => {
    setBusy(true)
    const result = await share(building, () => makeShareImage(building, art.current?.querySelector('svg') ?? null))
    setOutcome(result)
    setBusy(false)
    if (result === 'failed') sound.play('error')
    else if (result !== 'cancelled') sound.play('success')
  }

  return (
    <Dialog label="It's a match" onClose={onKeepSwiping} className="match">
      <div className="match-art" data-land-use={building.landUse} ref={art}>
        <Facade building={building} />
        <span className="stamp stamp-approve stamp-static" aria-hidden="true">Approved</span>
      </div>
      <h2 className="match-title">It's a match</h2>
      <p className="match-text">
        {building.name} approved you back. {RARITY_LABEL[building.rarity]} find, added to your portfolio.
      </p>
      {reaction && <p className="match-reaction">“{reaction}”</p>}
      <div className="match-actions">
        <button type="button" className="btn btn-primary" onClick={onKeepSwiping}>Keep swiping</button>
        <div className="match-row">
          <button type="button" className="btn" onClick={onShare} disabled={busy}>
            {busy ? 'Making image…' : 'Share'}
          </button>
          <button type="button" className="btn" onClick={onPortfolio}>See portfolio</button>
        </div>
        <p className="share-status" role="status">{outcome ? OUTCOME_MESSAGE[outcome] : ''}</p>
      </div>
    </Dialog>
  )
}
