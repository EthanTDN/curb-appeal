import { useEffect, useState } from 'react'
import { rangeLabel, type Period, type Which } from '../api/leaderboard'
import { approvalRate, sorted, sum, swipes, type Counts, type LoadTeamStats, type SortBy, type TeamStats as Stats } from '../api/team'
import type { Building } from '../data/schema'

const TABS: { period: Period; label: string }[] = [
  { period: 'week', label: 'Week' },
  { period: 'month', label: 'Month' },
  { period: 'all', label: 'All time' },
]

const OTHER: Record<Exclude<Period, 'all'>, Record<Which, string>> = {
  week: { current: 'See last week', previous: 'Back to this week' },
  month: { current: 'See last month', previous: 'Back to this month' },
}

const SORT_LABEL: Record<SortBy, string> = {
  swipes: 'Most swiped',
  approvals: 'Most approved',
  denials: 'Most denied',
  rate: 'Best rate',
}

/** How many days the by-day table shows before "Show all". */
export const DAYS_SHOWN = 14

const n = (value: number) => value.toLocaleString('en-US')
const pct = (c: Counts) => {
  const rate = approvalRate(c)
  return rate === null ? '–' : `${rate}%`
}
const dayLabel = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })

type Loaded = Stats | 'failed' | 'refused'

/**
 * For the BuildSD team only: every building's approvals, denials and matches. The API refuses
 * everyone else, and nothing here is shown on the public leaderboards (API.md).
 */
export function TeamStats({ load, buildings, onBack }: {
  load: LoadTeamStats
  buildings: Building[]
  onBack: () => void
}) {
  const [period, setPeriod] = useState<Period>('week')
  const [which, setWhich] = useState<Which>('current')
  const [sortBy, setSortBy] = useState<SortBy>('swipes')
  const [allDays, setAllDays] = useState(false)
  const [loaded, setLoaded] = useState<Record<string, Loaded>>({})
  const [attempt, setAttempt] = useState(0)
  const key = `${period}:${which}`
  const stats = loaded[key]

  useEffect(() => {
    if (stats && stats !== 'failed') return
    let current = true
    load(period, which).then(
      (s) => current && setLoaded((all) => ({ ...all, [key]: s ?? 'refused' })),
      () => current && setLoaded((all) => ({ ...all, [key]: 'failed' })),
    )
    return () => {
      current = false
    }
    // `stats` is left out on purpose: the fetch must not restart when its own result arrives.
  }, [load, period, which, key, attempt])

  const forgetFailed = () => setLoaded((all) => Object.fromEntries(Object.entries(all).filter(([, s]) => s !== 'failed')))
  const show = (p: Period, w: Which) => {
    forgetFailed()
    setPeriod(p)
    setWhich(w)
    setAllDays(false)
  }
  const retry = () => {
    forgetFailed()
    setAttempt((a) => a + 1)
  }

  const byId = new Map(buildings.map((b) => [b.id, b]))

  return (
    <section className="boards team" aria-labelledby="team-title">
      <div>
        <h1 id="team-title" className="page-title">Team stats</h1>
        <p className="boards-sub">Only the BuildSD team can open this page.</p>
      </div>

      <div className="hood-filter" role="group" aria-label="Time period">
        {TABS.map((t) => (
          <button key={t.period} type="button" className="chip" aria-pressed={period === t.period} onClick={() => show(t.period, 'current')}>
            {t.label}
          </button>
        ))}
      </div>

      {stats === undefined ? (
        <p className="empty-text loading" role="status">Adding up swipes…</p>
      ) : stats === 'failed' ? (
        <div className="empty">
          <h2 className="empty-big">Couldn't load the team stats</h2>
          <p className="empty-text">Check your connection, then try again.</p>
          <button type="button" className="btn btn-primary" onClick={retry}>Try again</button>
        </div>
      ) : stats === 'refused' ? (
        <div className="empty">
          <h2 className="empty-big">This page is for the BuildSD team</h2>
          <p className="empty-text">Sign in with a BuildSD team account to see it.</p>
          <button type="button" className="btn btn-primary" onClick={onBack}>Back to your portfolio</button>
        </div>
      ) : (
        <>
          <p className="boards-range">
            <span>{rangeLabel(stats)}</span>
            {period !== 'all' && (
              <button type="button" className="link-btn" onClick={() => show(period, which === 'current' ? 'previous' : 'current')}>
                {OTHER[period][which]}
              </button>
            )}
          </p>

          {stats.buildings.length === 0 ? (
            <div className="empty">
              <h2 className="empty-big">No swipes {period === 'all' ? 'yet' : which === 'current' ? `yet this ${period}` : `that ${period}`}</h2>
              <p className="empty-text">Numbers show up here as soon as players swipe.</p>
            </div>
          ) : (
            <>
              <Summary total={sum(stats.buildings)} />

              <div className="team-block">
                <h2 className="group-title">Buildings <span>{stats.buildings.length}</span></h2>
                <div className="hood-filter" role="group" aria-label="Sort buildings">
                  {(Object.keys(SORT_LABEL) as SortBy[]).map((by) => (
                    <button key={by} type="button" className="chip" aria-pressed={sortBy === by} onClick={() => setSortBy(by)}>
                      {SORT_LABEL[by]}
                    </button>
                  ))}
                </div>
                <table className="team-table">
                  <thead>
                    <tr>
                      <th scope="col">Building</th>
                      <th scope="col" className="num">Approved</th>
                      <th scope="col" className="num">Denied</th>
                      <th scope="col" className="num">Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sorted(stats.buildings, sortBy).map((row) => {
                      const b = byId.get(row.building)
                      return (
                        <tr key={row.building}>
                          <th scope="row">
                            <span className="team-name">{b ? b.name : row.building}</span>
                            <span className="board-meta">
                              {b ? b.neighborhood : 'No longer in the game'} · {n(row.matches)} {row.matches === 1 ? 'match' : 'matches'}
                            </span>
                          </th>
                          <td className="num">{n(row.approvals)}</td>
                          <td className="num">{n(row.denials)}</td>
                          <td className="num">{pct(row)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div className="team-block">
                <h2 className="group-title">By day</h2>
                <table className="team-table">
                  <thead>
                    <tr>
                      <th scope="col">Day</th>
                      <th scope="col" className="num">Approved</th>
                      <th scope="col" className="num">Denied</th>
                      <th scope="col" className="num">Matches</th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* Newest first: today is what the team looks for. */}
                    {[...stats.days].reverse().slice(0, allDays ? undefined : DAYS_SHOWN).map((d) => (
                      <tr key={d.day}>
                        <th scope="row" className="team-day">{dayLabel.format(new Date(`${d.day}T00:00:00Z`))}</th>
                        <td className="num">{n(d.approvals)}</td>
                        <td className="num">{n(d.denials)}</td>
                        <td className="num">{n(d.matches)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!allDays && stats.days.length > DAYS_SHOWN && (
                  <button type="button" className="link-btn" onClick={() => setAllDays(true)}>Show all {stats.days.length} days</button>
                )}
                {period === 'all' && <p className="totals">The by-day table covers the last 90 days.</p>}
              </div>
            </>
          )}

          <p className="totals">
            Players get 10 approvals a day and denying is free, so a denial often means “not a top pick today”, not dislike.
            Counts are anonymous: no player can be picked out of them.
          </p>
        </>
      )}
    </section>
  )
}

function Summary({ total }: { total: Counts }) {
  return (
    <dl className="team-summary">
      <div><dt>Swipes</dt><dd>{n(swipes(total))}</dd></div>
      <div><dt>Approved</dt><dd>{n(total.approvals)} <small>{pct(total)}</small></dd></div>
      <div><dt>Matches</dt><dd>{n(total.matches)}</dd></div>
    </dl>
  )
}
