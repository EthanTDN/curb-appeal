import { useState } from 'react'
import type { Building, Rarity } from '../data/schema'
import { RARITY_LABEL } from '../data/schema'
import type { GameState } from '../game/game'
import { Facade } from './Facade'

const ORDER: Rarity[] = ['landmark', 'rare', 'uncommon', 'common']

export function Portfolio({ state, buildings, onOpen, onBack, onReset }: {
  state: GameState
  buildings: Building[]
  onOpen: (b: Building) => void
  onBack: () => void
  onReset: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const byId = new Map(buildings.map((b) => [b.id, b]))
  const matched = state.matches.map((m) => byId.get(m.id)).filter((b): b is Building => !!b)

  return (
    <section className="portfolio" aria-labelledby="portfolio-title">
      <div className="portfolio-head">
        <h1 id="portfolio-title" className="page-title">Your portfolio</h1>
        <p className="portfolio-count">{matched.length} of {buildings.length} buildings</p>
      </div>

      {matched.length === 0 ? (
        <div className="empty">
          <p className="empty-big">No matches yet</p>
          <p className="empty-text">Approve a few buildings and see who approves you back. Rare ones play hard to get.</p>
          <button type="button" className="btn btn-primary" onClick={onBack}>Start swiping</button>
        </div>
      ) : (
        ORDER.map((rarity) => {
          const group = matched.filter((b) => b.rarity === rarity)
          if (!group.length) return null
          return (
            <div key={rarity} className="rarity-group">
              <h2 className={`group-title rarity-text-${rarity}`}>{RARITY_LABEL[rarity]} <span>{group.length}</span></h2>
              <ul className="tiles">
                {group.map((b) => (
                  <li key={b.id}>
                    <button type="button" className="tile" onClick={() => onOpen(b)} data-land-use={b.landUse}>
                      <Facade building={b} className="tile-art" />
                      <span className="tile-name">{b.name}</span>
                      <span className="tile-meta">{b.neighborhood}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )
        })
      )}

      <p className="totals">
        All time: {state.totals.approved} approved, {state.totals.denied} denied.
      </p>
      <button
        type="button"
        className={`reset${confirming ? ' is-confirming' : ''}`}
        onClick={() => (confirming ? onReset() : setConfirming(true))}
        onBlur={() => setConfirming(false)}
      >
        {confirming ? 'Tap again to remove all matches' : 'Reset progress'}
      </button>
    </section>
  )
}
