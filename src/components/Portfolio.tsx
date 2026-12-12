import { useState } from 'react'
import type { Building, Rarity } from '../data/schema'
import { LAND_USE_LABEL, RARITY_LABEL } from '../data/schema'
import type { AccountState } from '../auth/useAccount'
import type { GameState } from '../game/game'
import { inNeighborhood, matchedBuildings, neighborhoodCounts, portfolioStats } from '../game/portfolio'
import { Facade } from './Facade'

const ORDER: Rarity[] = ['landmark', 'rare', 'uncommon', 'common']

export function Portfolio({ state, buildings, onOpen, onBack, onReset, account = { status: 'off' }, onAccount = () => {}, hasProfile = true, onProfile = () => {}, onLeaderboards, onTeamStats, savedToAccount = false }: {
  state: GameState
  buildings: Building[]
  onOpen: (b: Building) => void
  account?: AccountState
  onAccount?: () => void
  /** Without a profile, the page invites the player to make one. */
  hasProfile?: boolean
  onProfile?: () => void
  /** Opens the leaderboards; left out where this build has no API. */
  onLeaderboards?: () => void
  /** Opens the team-only stats; given only when the signed-in account is on BuildSD's team. */
  onTeamStats?: () => void
  /** Progress is being saved to the signed-in account, so a reset reaches every device. */
  savedToAccount?: boolean
  onBack: () => void
  onReset: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const matched = matchedBuildings(state, buildings)
  const hoods = neighborhoodCounts(matched)
  // Forget a filter whose neighborhood is no longer in the portfolio (e.g. after a reset).
  const hood = picked !== null && hoods.some((h) => h.name === picked) ? picked : null
  const shown = inNeighborhood(matched, hood)
  const stats = portfolioStats(shown, inNeighborhood(buildings, hood))

  return (
    <section className="portfolio" aria-labelledby="portfolio-title">
      <div className="portfolio-head">
        <h1 id="portfolio-title" className="page-title">Your portfolio</h1>
        <p className="portfolio-count">{matched.length} of {buildings.length} buildings</p>
      </div>

      {onLeaderboards && (
        <div className="account-row">
          <p>See what the rest of San Diego is approving.</p>
          <button type="button" className="btn btn-small" onClick={onLeaderboards}>Leaderboards</button>
        </div>
      )}

      {onTeamStats && (
        <div className="account-row">
          <p><strong>BuildSD team:</strong> every building’s approvals and denials.</p>
          <button type="button" className="btn btn-small" onClick={onTeamStats}>Team stats</button>
        </div>
      )}

      {!hasProfile && (
        <div className="account-row invite-row">
          <p>Buildings want to know who’s swiping. Make a dating profile.</p>
          <button type="button" className="btn btn-small btn-primary" onClick={onProfile}>Make profile</button>
        </div>
      )}

      {account.status !== 'off' && (
        <div className="account-row">
          {account.status === 'signed-in' ? (
            <>
              <p>Signed in as <strong>{account.user.displayName || account.user.email}</strong></p>
              <button type="button" className="btn btn-small" onClick={onAccount}>Account</button>
            </>
          ) : (
            <>
              <p>Have a BuildSD account? Sign in to save your portfolio and take it to any device.</p>
              <button type="button" className="btn btn-small btn-primary" onClick={onAccount}>Sign in</button>
            </>
          )}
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

          {ORDER.map((rarity) => {
          const group = shown.filter((b) => b.rarity === rarity)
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
          })}
        </>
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
        {confirming ? (savedToAccount ? 'Tap again to remove all matches, on every device' : 'Tap again to remove all matches') : 'Reset progress'}
      </button>
    </section>
  )
}
