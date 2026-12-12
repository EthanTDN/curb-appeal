import type { Building } from '../data/schema'
import { RARITY_LABEL, STATUS_LABEL } from '../data/schema'
import { Facade } from './Facade'

export function keyStats(b: Building): { label: string; value: string }[] {
  const s = b.stats
  const out = [{ label: s.stories === 1 ? 'story' : 'stories', value: String(s.stories) }]
  if (s.homes) out.push({ label: 'homes', value: s.homes.toLocaleString() })
  else if (s.commercialSqft) out.push({ label: 'sq ft', value: `${Math.round(s.commercialSqft / 1000)}k` })
  if (s.year) out.push({ label: b.status === 'complete' ? 'built' : 'opening', value: String(s.year) })
  return out
}

/** The tag a building wears on its day (src/game/featured.ts). */
export function DayTag({ className = '' }: { className?: string }) {
  return (
    <span className={`day-tag ${className}`.trim()}>
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.3l1.9 4.2 4.6.5-3.4 3.1.9 4.6L8 11.4l-4 2.3.9-4.6L1.5 6l4.6-.5z" /></svg>
      Building of the day
    </span>
  )
}

/** The face of a building: a parody of a posted "Notice of proposed development" sign. */
export function ProfileCard({ building, featured = false }: { building: Building; /** It is the building of the day. */ featured?: boolean }) {
  return (
    <article className="card" data-land-use={building.landUse} aria-label={building.name}>
      <div className="card-photo">
        {building.photos[0] ? (
          <img src={building.photos[0].src} alt={building.photos[0].alt} draggable={false} />
        ) : (
          <Facade building={building} />
        )}
        {building.placeholder && <span className="sample-tag">Sample building</span>}
        <span className={`rarity rarity-${building.rarity}`}>{RARITY_LABEL[building.rarity]}</span>
        {featured && <DayTag />}
      </div>
      <div className="notice">
        <p className="notice-head">Notice of proposed romance</p>
        <h2 className="building-name">{building.name}</h2>
        <p className="building-meta">
          {building.neighborhood}, {STATUS_LABEL[building.status].toLowerCase()}
        </p>
        <dl className="stat-strip">
          {keyStats(building).map((s) => (
            <div key={s.label}>
              <dt>{s.label}</dt>
              <dd>{s.value}</dd>
            </div>
          ))}
        </dl>
        <p className="bio">{building.bio}</p>
      </div>
    </article>
  )
}
