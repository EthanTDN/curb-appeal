import { Component, type ReactNode } from 'react'

interface Props {
  children: ReactNode
  /** Injected in tests. */
  reload?: () => void
}

/**
 * Catches an error thrown while a screen is being drawn. Without it React takes the whole
 * app down and the player is left looking at a blank page. The game saves after every swipe,
 * so reloading loses nothing.
 */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    const reload = this.props.reload ?? (() => window.location.reload())
    return (
      <div className="app">
        <header className="topbar">
          <span className="wordmark">Curb Appeal</span>
        </header>
        <main className="main">
          <section className="empty">
            <h1 className="empty-big">Something broke</h1>
            <p className="empty-text">Reload the game to carry on. Your progress is saved.</p>
            <button type="button" className="btn btn-primary" onClick={reload}>Reload the game</button>
          </section>
        </main>
      </div>
    )
  }
}
