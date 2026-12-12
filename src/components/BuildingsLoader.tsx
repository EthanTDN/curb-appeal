import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { Building } from '../data/schema'

interface Props {
  load: () => Promise<Building[]>
  children: (buildings: Building[]) => ReactNode
}

type Status = { buildings: Building[] } | 'loading' | 'failed'

/** Fetches the building list, then renders the app with it. Offers a retry if it can't. */
export function BuildingsLoader({ load, children }: Props) {
  const [status, setStatus] = useState<Status>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    load().then(
      (buildings) => current && setStatus({ buildings }),
      () => current && setStatus('failed'),
    )
    return () => {
      current = false
    }
  }, [load, attempt])

  const retry = useCallback(() => {
    setStatus('loading')
    setAttempt((n) => n + 1)
  }, [])

  if (typeof status === 'object') return <>{children(status.buildings)}</>

  return (
    <div className="app">
      <header className="topbar">
        <span className="wordmark">Curb Appeal</span>
      </header>
      <main className="main">
        {status === 'loading' ? (
          <section className="empty loading">
            <p className="empty-text" role="status">Loading buildings…</p>
          </section>
        ) : (
          <section className="empty">
            <h1 className="empty-big">Couldn't load the buildings</h1>
            <p className="empty-text">Check your connection, then try again.</p>
            <button type="button" className="btn btn-primary" onClick={retry}>
              Try again
            </button>
          </section>
        )}
      </main>
    </div>
  )
}
