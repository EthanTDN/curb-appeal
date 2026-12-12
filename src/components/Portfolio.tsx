import { useState } from 'react'
import type { Building, Rarity } from '../data/schema'
import { LAND_USE_LABEL, RARITY_LABEL } from '../data/schema'
import type { GameState } from '../game/game'
import { inNeighborhood, matchedBuildings, neighborhoodCounts, portfolioStats, rarestFirst } from '../game/portfolio'
import { BuildingArt } from './BuildingArt'

const ORDER: Rarity[] = ['landmark', 'rare', 'uncommon', 'common']

export function Portfolio({ state, buildings, onOpen, onBack, hasProfile = true, onProfile = () => {}, savedToAccount = false, onSignIn }: {
  state: GameState
  buildings: Building[]
  onOpen: (b: Building) => void
  /** Without a profile, the page invites the player to make one. */
  hasProfile?: boolean
  onProfile?: () => void
  /** The portfolio is being saved to the signed-in BuildSD account. */
  savedToAccount?: boolean
  /** Opens sign-in; given only when this build has sign-in and nobody is signed in. */
  onSignIn?: () => void
  onBack: () => void
}) {
  const [picked, setPicked] = useState<string | null>(null)
  const matched = matchedBuildings(state, buildings)
  const hoods = neighborhoodCounts(matched)
  // Forget a filter whose neighborhood is no longer in the portfolio (e.g. after a reset).
  const hood = picked !== null && hoods.some((h) => h.name === picked) ? picked : null
  const shown = rarestFirst(inNeighborhood(matched, hood))
  const stats = portfolioStats(shown, inNeighborhood(buildings, hood))

  return (
    <section className="portfolio" aria-labelledby="portfolio-title">
      <div className="portfolio-head">
        <h1 id="portfolio-title" className="page-title">Your portfolio</h1>
        <p className="portfolio-count">{matched.length} of {buildings.length} buildings</p>
      </div>

      {!hasProfile && (
        <div className="account-row invite-row">
          <p>Buildings want to know who’s swiping. Make a dating profile.</p>
          <button type="button" className="btn btn-small btn-primary" onClick={onProfile}>Make profile</button>
        </div>
      )}

      {matched.length === 0 ? (
        <div className="empty">
          <p className="empty-big">No matches yet</p>
          <p className="empty-text">Approve a few buildings and see who approves you back. Rare ones play hard to get.</p>
          <button type="button" className="btn btn-primary" onClick={onBack}>Start swiping</button>
        </div>
      ) : (
        <>
          {hoods.length > 1 && (
            <div className="hood-filter" role="group" aria-label="Filter by neighborhood">
              <button type="button" className="chip" aria-pressed={hood === null} onClick={() => setPicked(null)}>
                All <span>{matched.length}</span>
              </button>
              {hoods.map((h) => (
                <button key={h.name} type="button" className="chip" aria-pressed={hood === h.name} onClick={() => setPicked(h.name)}>
                  {h.name} <span>{h.count}</span>
                </button>
              ))}
            </div>
          )}

          <section className="stats" aria-label={hood ? `Stats for ${hood}` : 'Portfolio stats'}>
            <dl className="stats-rarity">
              {ORDER.map((r) => (
                <div key={r} className={stats.rarity[r].total === 0 ? 'is-none' : undefined}>
                  <dt className={`rarity-text-${r}`}>{RARITY_LABEL[r]}</dt>
                  <dd>
                    <span aria-hidden="true">{stats.rarity[r].have}<span className="stats-of">/{stats.rarity[r].total}</span></span>
                    <span className="visually-hidden">{stats.rarity[r].have} of {stats.rarity[r].total}</span>
                  </dd>
                </div>
              ))}
            </dl>
            <ul className="stats-uses" aria-label="By land use">
              {stats.landUse.map((u) => (
                <li key={u.landUse} data-land-use={u.landUse}>{LAND_USE_LABEL[u.landUse]} <strong>{u.count}</strong></li>
              ))}
            </ul>
          </section>

          {/* One grid, rarest first: a group per rarity left half-empty rows while a portfolio is small. */}
          <h2 className="visually-hidden">{hood ? `Your matches in ${hood}` : 'Your matches'}</h2>
          <ul className="tiles">
            {shown.map((b) => (
              <li key={b.id}>
                <button type="button" className="tile" onClick={() => onOpen(b)} data-land-use={b.landUse}>
                  <span className="tile-top">
                    <BuildingArt building={b} className="tile-art" lazy />
                    <span className={`rarity rarity-${b.rarity}`}>{RARITY_LABEL[b.rarity]}</span>
                  </span>
                  <span className="tile-name">{b.name}</span>
                  <span className="tile-meta">{b.neighborhood}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="totals">
        All time: {state.totals.approved.toLocaleString('en-US')} approved, {state.totals.denied.toLocaleString('en-US')} denied.
        {savedToAccount ? ' Saved to your BuildSD account.' : onSignIn ? ' Saved on this device only.' : ''}
      </p>
      {onSignIn && !savedToAccount && (
        <button type="button" className="text-button" onClick={onSignIn}>Save it to a BuildSD account</button>
      )}
    </section>
  )
}
