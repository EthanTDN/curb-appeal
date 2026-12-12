import { useState, type ComponentType } from 'react'

/**
 * A page that loads on demand, to keep what every visitor downloads small. Like React.lazy,
 * with two differences. Once the page's code has arrived (`preload` fetches it ahead of time)
 * it renders at once, with no moment of "Loading…"; the app preloads its pages as soon as the
 * deck is up, so in practice a tab opens instantly. And if the code can't be fetched, the
 * page says so and offers to try again, where React.lazy would take the whole app down.
 *
 * Render it inside a <Suspense>, which shows its fallback while the code is on its way.
 */
export function lazyPage<P extends object>(load: () => Promise<ComponentType<P>>, reload: () => void = () => window.location.reload()) {
  let Loaded: ComponentType<P> | null = null
  /** The fetch in flight, if there is one. */
  let pending: Promise<void> | null = null
  /** How many fetches in a row have failed. */
  let failures = 0

  const fetchCode = (): Promise<void> => {
    if (Loaded) return Promise.resolve()
    return (pending ??= load()
      .then(
        (component) => {
          Loaded = component
          failures = 0
        },
        () => {
          failures += 1
        },
      )
      .finally(() => {
        pending = null
      }))
  }

  /**
   * Fetches the page ahead of time. It never tries a second time: after a failed fetch the
   * page offers "Try again" when it is opened, and only that counts as another attempt.
   */
  const preload = (): Promise<void> => (failures > 0 ? Promise.resolve() : fetchCode())

  function Page(props: P) {
    const [, setAttempt] = useState(0)
    if (Loaded) return <Loaded {...props} />
    // On its way, or not asked for yet: Suspense shows its fallback until the promise settles,
    // then renders this again.
    if (pending) throw pending
    if (failures === 0) throw fetchCode()
    const retry = () => {
      void fetchCode()
      setAttempt((n) => n + 1)
    }
    return (
      <section className="empty">
        <h1 className="empty-big">Couldn't load this page</h1>
        {failures === 1 ? (
          <>
            <p className="empty-text">Check your connection, then try again.</p>
            <button type="button" className="btn btn-primary" onClick={retry}>Try again</button>
          </>
        ) : (
          // Trying again didn't help. The usual cause is a new version of the game going out
          // while this one was open, and then only a fresh copy of the page will do.
          <>
            <p className="empty-text">Still no luck. Reloading the game usually fixes it, and your progress is saved.</p>
            <button type="button" className="btn btn-primary" onClick={reload}>Reload the game</button>
          </>
        )}
      </section>
    )
  }

  return Object.assign(Page, { preload })
}
