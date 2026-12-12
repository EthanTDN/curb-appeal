import type { Building } from '../data/schema'
import { RARITY_LABEL, STATUS_LABEL } from '../data/schema'
import { Dialog } from './Dialog'
import { Facade } from './Facade'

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

export function ProfileSheet({ building, matched, onClose }: { building: Building; matched: boolean; onClose: () => void }) {
  return (
    <Dialog label={`${building.name} profile`} onClose={onClose} className="sheet">
      <div className="sheet-photo" data-land-use={building.landUse}>
        {building.photos[0] ? <img src={building.photos[0].src} alt={building.photos[0].alt} /> : <Facade building={building} />}
        <button type="button" className="close" onClick={onClose} aria-label="Close profile">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <div className="sheet-body">
        <h2 className="building-name">{building.name}</h2>
        <p className="building-meta">{building.neighborhood}{matched && ', in your portfolio'}</p>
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
      </div>
    </Dialog>
  )
}
