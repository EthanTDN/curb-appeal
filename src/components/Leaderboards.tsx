import { useEffect, useRef, useState } from 'react'
import { datesLabel, rangeLabel, topHeading, type Leaderboard, type LoadLeaderboard, type Period, type Which } from '../api/leaderboard'
import { LAND_USE_LABEL, type Building, type LandUse } from '../data/schema'
import { OUTCOME_MESSAGE, shareTop, type ShareOutcome } from '../share/share'
import { useSound } from '../sound/SoundContext'
import { BuildingArt } from './BuildingArt'
import { retryImport } from '../retryImport'

/** The code that draws the share image, fetched when someone first shares (afresh after a failure: retryImport.ts). */
const topCard = retryImport(() => import('../share/topCard'))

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

/** Shares the board's number one as an image. Only that building and its approvals are on it. */
function ShareTop({ board, building, approvals, art, link, share }: {
  board: Leaderboard
  building: Building
  approvals: number
  /** Finds the building's drawing on the page. */
  art: () => SVGSVGElement | null
  link?: string
  share: typeof shareTop
}) {
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null)
  const sound = useSound()
  const heading = topHeading(board)

  const onShare = async () => {
    setBusy(true)
    const top = { building, approvals, heading, dates: datesLabel(board) }
    // The code that draws the image loads when someone first shares, not with the game.
    const result = await share(building, heading, () => topCard().then((m) => m.makeTopImage(top, art())), link)
    setOutcome(result)
    setBusy(false)
    if (result === 'failed') sound.play('error')
    else if (result !== 'cancelled') sound.play('success')
  }

  return (
    <div className="board-share">
      <button type="button" className="btn btn-small" onClick={onShare} disabled={busy}>
        {busy ? 'Making image…' : 'Share the top building'}
      </button>
      <p className="share-status" role="status">{outcome ? OUTCOME_MESSAGE[outcome] : ''}</p>
    </div>
  )
}

/**
 * What everyone is approving: the top buildings, neighborhoods and building types for a week,
 * a month or all time. Only the top of each list exists; there is no "most denied" (API.md).
 */
export function Leaderboards({ load, buildings, mine, onOpen, onBack, linkTo, share = shareTop }: {
  load: LoadLeaderboard
  buildings: Building[]
  /** Ids of the buildings in this player's portfolio. Worked out on the device; the API never hears of it. */
  mine?: ReadonlySet<string>
  onOpen: (b: Building) => void
  onBack: () => void
  /** The web address that opens a building's profile; it goes out with a shared image. */
  linkTo?: (b: Building) => string
  /** Injected in tests. */
  share?: typeof shareTop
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
  // The board's number one, if this copy of the app knows it. (If it doesn't, nothing is offered
  // to share: the next building down must not be passed off as the top one.)
  const first = board && board !== 'failed' ? board.buildings[0] : undefined
  const top = first ? byId.get(first.building) : undefined
  const topArt = useRef<HTMLSpanElement>(null)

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
                          <button type="button" className={`board-row${b === top ? ' is-top' : ''}`} data-land-use={b.landUse} onClick={() => onOpen(b)}>
                            <span className="board-rank">{i + 1}</span>
                            {b === top && (
                              <span className="board-art" aria-hidden="true" ref={topArt}><BuildingArt building={b} decorative keepDrawing /></span>
                            )}
                            <span className="board-what">
                              <span className="board-name">{b.name}</span>
                              <span className="board-meta">{b.neighborhood}</span>
                              {mine?.has(b.id) && (
                                <span className="board-mine">
                                  <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6.5l2.6 2.6L10 3.4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                                  In your portfolio
                                </span>
                              )}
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
                {top && first && (
                  <ShareTop
                    key={key}
                    board={board}
                    building={top}
                    approvals={first.approvals}
                    art={() => topArt.current?.querySelector('svg') ?? null}
                    link={linkTo?.(top)}
                    share={share}
                  />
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
