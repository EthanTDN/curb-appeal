import { useState } from 'react'
import type { Building, Rarity } from '../data/schema'
import { LAND_USE_LABEL, RARITY_LABEL } from '../data/schema'
import { daySummary, type GameState } from '../game/game'
import { filterChips, inNeighborhood, matchedBuildings, neighborhoodCounts, portfolioStats, rarestFirst } from '../game/portfolio'
import { BuildingArt } from './BuildingArt'
import { Dialog } from './Dialog'

const ORDER: Rarity[] = ['landmark', 'rare', 'uncommon', 'common']

const realNow = () => new Date()

export function Portfolio({ state, buildings, onOpen, onBack, hasProfile = true, onProfile = () => {}, savedToAccount = false, onSignIn, unread, seen, now = realNow }: {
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
  /** Matches whose first chat message hasn't been read. */
  unread?: Set<string>
  /** Today's matches whose profile has been opened: no longer New. */
  seen?: Set<string>
  onBack: () => void
  /** Injected in tests. */
  now?: () => Date
}) {
  const [picked, setPicked] = useState<string | null>(null)
  const [choosing, setChoosing] = useState(false)
  const matched = matchedBuildings(state, buildings)
  const hoods = neighborhoodCounts(matched)
  // Forget a filter whose neighborhood is no longer in the portfolio (e.g. after a reset).
  const hood = picked !== null && hoods.some((h) => h.name === picked) ? picked : null
  const shown = rarestFirst(inNeighborhood(matched, hood))
  // Today's matches wear a "New" tag until their profile is opened, or the day rolls over.
  const fresh = new Set(daySummary(state, now()).matched.filter((id) => !seen?.has(id)))
  // With many neighborhoods the row keeps the biggest, and "More" opens the full list.
  const chips = filterChips(hoods, hood)
  const choose = (name: string | null) => {
    setPicked(name)
    setChoosing(false)
  }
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
              {chips.row.map((h) => (
                <button key={h.name} type="button" className="chip" aria-pressed={hood === h.name} onClick={() => setPicked(h.name)}>
                  {h.name} <span>{h.count}</span>
                </button>
              ))}
              {chips.more > 0 && (
                <button type="button" className="chip chip-more" aria-haspopup="dialog" onClick={() => setChoosing(true)}>
                  More <span>{chips.more}</span>
                </button>
              )}
            </div>
          )}

          {choosing && (
            <Dialog label="Choose a neighborhood" onClose={() => setChoosing(false)} className="sheet">
              <div className="sheet-body">
                <div className="account-head">
                  <h2 className="sheet-title">Neighborhoods</h2>
                  <button type="button" className="close close-inline" onClick={() => setChoosing(false)} aria-label="Close">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                  </button>
                </div>
                <ul className="hood-list">
                  <li>
                    <button type="button" className="hood-pick" aria-pressed={hood === null} onClick={() => choose(null)}>
                      All neighborhoods <span>{matched.length}</span>
                    </button>
                  </li>
                  {[...hoods].sort((a, b) => a.name.localeCompare(b.name)).map((h) => (
                    <li key={h.name}>
                      <button type="button" className="hood-pick" aria-pressed={hood === h.name} onClick={() => choose(h.name)}>
                        {h.name} <span>{h.count}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </Dialog>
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
                    {fresh.has(b.id) && <span className="tile-new">New</span>}
                    <span className={`rarity rarity-${b.rarity}`}>{RARITY_LABEL[b.rarity]}</span>
                    {unread?.has(b.id) && (
                      <span className="tile-chat">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5h16v10H10l-4.5 3.5v-3.5H4Z" /></svg>
                        <span className="visually-hidden">New message</span>
                      </span>
                    )}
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
