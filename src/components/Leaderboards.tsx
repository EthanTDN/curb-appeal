import { useEffect, useState } from 'react'
import { rangeLabel, type Leaderboard, type LoadLeaderboard, type Period, type Which } from '../api/leaderboard'
import { LAND_USE_LABEL, type Building, type LandUse } from '../data/schema'

const TABS: { period: Period; label: string }[] = [
  { period: 'week', label: 'Week' },
  { period: 'month', label: 'Month' },
  { period: 'all', label: 'All time' },
]

const OTHER: Record<Exclude<Period, 'all'>, Record<Which, string>> = {
  week: { current: 'See last week', previous: 'Back to this week' },
  month: { current: 'See last month', previous: 'Back to this month' },
}

type Loaded = Leaderboard | 'failed'

const approvals = (n: number) => (
  <span className="board-count">
    {n.toLocaleString('en-US')} <small>{n === 1 ? 'approval' : 'approvals'}</small>
  </span>
)

/**
 * What everyone is approving: the top buildings, neighborhoods and building types for a week,
 * a month or all time. Only the top of each list exists; there is no "most denied" (API.md).
 */
export function Leaderboards({ load, buildings, onOpen, onBack }: {
  load: LoadLeaderboard
  buildings: Building[]
  onOpen: (b: Building) => void
  onBack: () => void
}) {
  const [period, setPeriod] = useState<Period>('week')
  const [which, setWhich] = useState<Which>('current')
  // Boards already fetched this visit, so going back to a tab is instant.
  const [loaded, setLoaded] = useState<Record<string, Loaded>>({})
  const [attempt, setAttempt] = useState(0)
  const key = `${period}:${which}`
  const board = loaded[key]

  useEffect(() => {
    if (board && board !== 'failed') return
    let current = true
    load(period, which).then(
      (b) => current && setLoaded((all) => ({ ...all, [key]: b })),
      () => current && setLoaded((all) => ({ ...all, [key]: 'failed' })),
    )
    return () => {
      current = false
    }
    // `board` is left out on purpose: the fetch must not restart when its own result arrives.
  }, [load, period, which, key, attempt])

  // Forgetting failed boards means coming back to one shows "Counting…" and tries again.
  const forgetFailed = () => setLoaded((all) => Object.fromEntries(Object.entries(all).filter(([, b]) => b !== 'failed')))
  const show = (p: Period, w: Which) => {
    forgetFailed()
    setPeriod(p)
    setWhich(w)
  }
  const retry = () => {
    forgetFailed()
    setAttempt((n) => n + 1)
  }

  const byId = new Map(buildings.map((b) => [b.id, b]))

  return (
    <section className="boards" aria-labelledby="boards-title">
      <div>
        <h1 id="boards-title" className="page-title">Leaderboards</h1>
        <p className="boards-sub">What San Diego is approving.</p>
      </div>

      <div className="hood-filter" role="group" aria-label="Time period">
        {TABS.map((t) => (
          <button key={t.period} type="button" className="chip" aria-pressed={period === t.period} onClick={() => show(t.period, 'current')}>
            {t.label}
          </button>
        ))}
      </div>

      {board === undefined ? (
        <p className="empty-text loading" role="status">Counting approvals…</p>
      ) : board === 'failed' ? (
        <div className="empty">
          <h2 className="empty-big">Couldn't load the leaderboards</h2>
          <p className="empty-text">Check your connection, then try again.</p>
          <button type="button" className="btn btn-primary" onClick={retry}>Try again</button>
        </div>
      ) : (
        <>
          <p className="boards-range">
            <span>{rangeLabel(board)}</span>
            {period !== 'all' && (
              <button type="button" className="link-btn" onClick={() => show(period, which === 'current' ? 'previous' : 'current')}>
                {OTHER[period][which]}
              </button>
            )}
          </p>

          {board.buildings.length + board.neighborhoods.length + board.landUses.length === 0 ? (
            <div className="empty">
              <h2 className="empty-big">Not enough swipes yet</h2>
              <p className="empty-text">
                A building shows up here once it has {board.minSwipes} swipes
                {period === 'all' ? '' : which === 'current' ? ` this ${period}` : ` in that ${period}`}.
              </p>
              <button type="button" className="btn btn-primary" onClick={onBack}>Start swiping</button>
            </div>
          ) : (
            <>
              <div>
                <h2 className="group-title">Buildings</h2>
                {board.buildings.some((r) => byId.has(r.building)) ? (
                  <ol className="board">
                    {board.buildings.map((r, i) => {
                      const b = byId.get(r.building)
                      // A building this copy of the app doesn't know yet (it was added since) is skipped.
                      if (!b) return null
                      return (
                        <li key={b.id}>
                          <button type="button" className="board-row" data-land-use={b.landUse} onClick={() => onOpen(b)}>
                            <span className="board-rank">{i + 1}</span>
                            <span className="board-what">
                              <span className="board-name">{b.name}</span>
                              <span className="board-meta">{b.neighborhood}</span>
                            </span>
                            {approvals(r.approvals)}
                          </button>
                        </li>
                      )
                    })}
                  </ol>
                ) : (
                  <p className="board-none">No building has {board.minSwipes} swipes yet.</p>
                )}
              </div>

              {board.neighborhoods.length > 0 && (
                <div>
                  <h2 className="group-title">Neighborhoods</h2>
                  <ol className="board">
                    {board.neighborhoods.map((r, i) => (
                      <li key={r.neighborhood} className="board-row">
                        <span className="board-rank">{i + 1}</span>
                        <span className="board-what"><span className="board-name">{r.neighborhood}</span></span>
                        {approvals(r.approvals)}
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {board.landUses.length > 0 && (
                <div>
                  <h2 className="group-title">Building types</h2>
                  <ol className="board">
                    {board.landUses.map((r, i) => (
                      <li key={r.landUse} className="board-row" data-land-use={r.landUse}>
                        <span className="board-rank">{i + 1}</span>
                        <span className="board-what"><span className="board-name">{LAND_USE_LABEL[r.landUse as LandUse] ?? r.landUse}</span></span>
                        {approvals(r.approvals)}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </>
          )}

          <p className="totals">
            Counted anonymously and updated every 10 minutes. Buildings and neighborhoods are listed once they have {board.minSwipes} swipes
            and are approved at least as often as average.
          </p>
        </>
      )}
    </section>
  )
}
