// The phone's Back button closes what is open instead of leaving the game.
//
// Each thing that is open (a page other than Swipe, a sheet over it) gets one entry of its own
// in the browser's history, added when it opens. Back takes the top entry off, and the game
// closes the topmost open thing to match. When something closes another way (its own button,
// Escape, the backdrop) the game steps back over its entry itself, so the history never holds
// an entry for something that is no longer open and Back never needs a second press.
//
// The entries are only added after a tap, never on their own after a Back press: Chrome skips
// entries a page adds without the player having touched it.

/** The parts of window.history this needs. */
export interface HistoryLike {
  readonly state: unknown
  pushState(state: unknown, unused: string): void
  go(delta: number): void
}

export interface BackStack {
  /** Registers something that is open; `close` closes it. Returns the function that takes it off again. */
  add(close: () => void): () => void
}

/** Where an entry's depth is kept in its history state: 1 for the first open thing, 2 for one over it. */
const MARK = 'curbAppealDepth'

function depthOf(state: unknown): number {
  const depth = typeof state === 'object' && state !== null ? (state as Record<string, unknown>)[MARK] : undefined
  return typeof depth === 'number' && depth > 0 ? depth : 0
}

/**
 * @param listen calls `onMove` whenever the browser has moved through its history (popstate)
 * @param defer runs a function once everything opening and closing right now has settled. React
 *   closes one thing and opens the next within a single update, so the end of the current task
 *   is late enough, and it keeps the moment between a close and its step back as short as it can be.
 */
export function createBackStack(
  history: HistoryLike,
  listen: (onMove: () => void) => void,
  defer: (fn: () => void) => void = queueMicrotask,
): BackStack {
  const layers: { close: () => void }[] = []
  // After a reload on one of our entries, that entry is where this visit starts from.
  const base = depthOf(history.state)
  /** How many of our entries are on the history, as far as we have asked for. */
  let have = 0
  /** Steps back the game has asked for itself and not yet seen happen. */
  let ownSteps = 0
  let scheduled = false
  /** Set when the browser refuses history changes (some embedded frames): Back then works as it always did. */
  let off = false

  const settle = () => {
    scheduled = false
    if (off) return
    const want = layers.length
    try {
      for (; have < want; have++) {
        const state = typeof history.state === 'object' && history.state !== null ? history.state : {}
        history.pushState({ ...state, [MARK]: base + have + 1 }, '')
      }
      if (have > want) {
        ownSteps++
        history.go(want - have)
        have = want
      }
    } catch {
      off = true
    }
  }
  const schedule = () => {
    if (scheduled) return
    scheduled = true
    defer(settle)
  }

  listen(() => {
    if (off) return
    if (ownSteps > 0) {
      // Our own step back, after something was closed with its button.
      ownSteps--
      return
    }
    // The player went Back (or Forward): the entry now showing says how much should be open.
    have = Math.max(0, depthOf(history.state) - base)
    for (const layer of layers.slice(have).reverse()) layer.close()
    // Whatever that left open or shut, bring the history back in step.
    schedule()
  })

  return {
    add(close) {
      const layer = { close }
      layers.push(layer)
      schedule()
      return () => {
        const at = layers.indexOf(layer)
        if (at >= 0) layers.splice(at, 1)
        schedule()
      }
    },
  }
}

/**
 * The real thing, on the page's own history. Null where the game is shown inside another page
 * (a frame): there the Back button belongs to that page, and stepping through a shared history
 * could take the player out of it.
 */
export function browserBackStack(win: Window = window): BackStack | null {
  let framed = true
  try {
    framed = win.self !== win.top
  } catch {
    // Not allowed to look: that only happens inside someone else's page.
  }
  return framed ? null : createBackStack(win.history, (onMove) => win.addEventListener('popstate', onMove))
}
