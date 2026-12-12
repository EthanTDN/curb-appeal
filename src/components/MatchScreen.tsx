import type { Building } from '../data/schema'
import { RARITY_LABEL } from '../data/schema'
import { Dialog } from './Dialog'
import { Facade } from './Facade'

export function MatchScreen({ building, onKeepSwiping, onPortfolio }: {
  building: Building
  onKeepSwiping: () => void
  onPortfolio: () => void
}) {
  return (
    <Dialog label="It's a match" onClose={onKeepSwiping} className="match">
      <div className="match-art" data-land-use={building.landUse}>
        <Facade building={building} />
        <span className="stamp stamp-approve stamp-static" aria-hidden="true">Approved</span>
      </div>
      <h2 className="match-title">It's a match</h2>
      <p className="match-text">
        {building.name} approved you back. {RARITY_LABEL[building.rarity]} find, added to your portfolio.
      </p>
      <div className="match-actions">
        <button type="button" className="btn btn-primary" onClick={onKeepSwiping}>Keep swiping</button>
        <button type="button" className="btn" onClick={onPortfolio}>See portfolio</button>
      </div>
    </Dialog>
  )
}
