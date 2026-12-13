import { describe, expect, it, vi } from 'vitest'
import { browserBackStack, createBackStack, type HistoryLike } from './backStack'

/**
 * A browser history small enough to reason about: a list of entries and a position. Like the
 * real one, go() happens later (`land()`), and moving tells whoever listens.
 */
function fakeBrowser(start: unknown = null) {
  const entries: unknown[] = [start]
  let at = 0
  let onMove = () => {}
  const landing: (() => void)[] = []
  const soon: (() => void)[] = []
  const move = (delta: number) => {
    const to = at + delta
    if (to < 0 || to >= entries.length) return false
    at = to
    onMove()
    return true
  }
  const history: HistoryLike = {
    get state() {
      return entries[at]
    },
    pushState(state) {
      entries.length = at + 1
      entries.push(state)
      at++
    },
    go: (delta) => void landing.push(() => move(delta)),
  }
  const settle = () => {
    while (soon.length) soon.shift()!()
  }
  return {
    stack: createBackStack(history, (fn) => (onMove = fn), (fn) => void soon.push(fn)),
    history,
    /** Runs what the game put off until things settled. */
    settle,
    /** The game's own steps back arrive. */
    land() {
      while (landing.length) landing.shift()!()
      settle()
    },
    /** The player presses Back or Forward. False when there is nowhere to go: the browser would leave the page. */
    press(delta: -1 | 1 = -1) {
      const moved = move(delta)
      settle()
      return moved
    },
    get at() {
      return at
    },
    get length() {
      return entries.length
    },
  }
}

/** Something open that takes itself off the stack when closed, like a sheet. */
function opened(stack: ReturnType<typeof fakeBrowser>['stack']) {
  const layer = { open: true, close: vi.fn(() => layer.shut()), shut: () => {} }
  const remove = stack.add(() => layer.close())
  layer.shut = () => {
    layer.open = false
    remove()
  }
  return layer
}

describe('createBackStack', () => {
  it('adds a history entry when something opens, and Back closes it', () => {
    const b = fakeBrowser()
    const sheet = opened(b.stack)
    expect(b.at).toBe(0)
    b.settle()
    expect(b.at).toBe(1)

    expect(b.press()).toBe(true)
    expect(sheet.close).toHaveBeenCalledTimes(1)
    expect(b.at).toBe(0)
    // Nothing open and nothing of ours left behind: the next Back leaves the game.
    expect(b.press()).toBe(false)
  })

  it('steps back over its entry when the thing is closed some other way, without closing anything else', () => {
    const b = fakeBrowser()
    const page = opened(b.stack)
    const sheet = opened(b.stack)
    b.settle()
    expect(b.at).toBe(2)

    sheet.shut()
    b.settle()
    b.land()
    expect(b.at).toBe(1)
    expect(page.close).not.toHaveBeenCalled()
    expect(page.open).toBe(true)

    // One press of Back for the page, as if the sheet had never been open.
    b.press()
    expect(page.close).toHaveBeenCalledTimes(1)
    expect(b.at).toBe(0)
  })

  it('closes the top thing first: a sheet over a page, then the page', () => {
    const b = fakeBrowser()
    const page = opened(b.stack)
    b.settle()
    const sheet = opened(b.stack)
    b.settle()

    b.press()
    expect(sheet.close).toHaveBeenCalledTimes(1)
    expect(page.close).not.toHaveBeenCalled()
    // No entry is added back after a Back press: the page still has the one it opened with.
    expect(b.at).toBe(1)

    b.press()
    expect(page.close).toHaveBeenCalledTimes(1)
    expect(b.at).toBe(0)
  })

  it('reuses the entry when one thing closes as another opens', () => {
    const b = fakeBrowser()
    const match = opened(b.stack)
    b.settle()
    const go = vi.spyOn(b.history, 'go')
    const push = vi.spyOn(b.history, 'pushState')

    match.shut()
    const page = opened(b.stack)
    b.settle()
    expect(go).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()

    b.press()
    expect(page.close).toHaveBeenCalledTimes(1)
    expect(match.close).not.toHaveBeenCalled()
  })

  it('adds one entry for something opened, closed and opened again in the same moment', () => {
    const b = fakeBrowser()
    opened(b.stack).shut()
    opened(b.stack)
    b.settle()
    expect(b.at).toBe(1)
    expect(b.length).toBe(2)
  })

  it('copes with something opening before its own step back has arrived', () => {
    const b = fakeBrowser()
    const first = opened(b.stack)
    b.settle()
    first.shut()
    b.settle() // asks for the step back, which has not happened yet
    const second = opened(b.stack)
    b.settle()
    b.land()
    expect(second.close).not.toHaveBeenCalled()

    b.press()
    expect(second.close).toHaveBeenCalledTimes(1)
    expect(b.at).toBe(0)
  })

  it('gives the entry back to something that stays open when asked to close', () => {
    const b = fakeBrowser()
    // Like the team page: Back goes to the page it came from, and that page is open too.
    const stays = vi.fn()
    b.stack.add(stays)
    b.settle()
    b.press()
    expect(stays).toHaveBeenCalledTimes(1)
    expect(b.at).toBe(1)
  })

  it('does nothing on Back or Forward when nothing is open', () => {
    const b = fakeBrowser()
    const sheet = opened(b.stack)
    b.settle()
    b.press()
    expect(sheet.close).toHaveBeenCalledTimes(1)

    // Forward lands on the entry the sheet had; nothing reopens, and the game steps back off it.
    b.press(1)
    b.land()
    expect(sheet.close).toHaveBeenCalledTimes(1)
    expect(b.at).toBe(0)
  })

  it('keeps what the page had in its history state', () => {
    const b = fakeBrowser({ theirs: 'kept' })
    opened(b.stack)
    b.settle()
    expect(b.history.state).toMatchObject({ theirs: 'kept' })
  })

  it('starts from where it is after a reload on one of its own entries', () => {
    const first = fakeBrowser()
    opened(first.stack)
    first.settle()
    // The page is reloaded with the sheet's entry showing: the game comes back with nothing open.
    const b = fakeBrowser(first.history.state)
    const go = vi.spyOn(b.history, 'go')
    const sheet = opened(b.stack)
    b.settle()
    expect(go).not.toHaveBeenCalled()
    expect(b.at).toBe(1)
    b.press()
    expect(sheet.close).toHaveBeenCalledTimes(1)
  })

  it('leaves Back alone where the browser refuses history changes', () => {
    const b = fakeBrowser()
    vi.spyOn(b.history, 'pushState').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    const go = vi.spyOn(b.history, 'go')
    const sheet = opened(b.stack)
    expect(() => b.settle()).not.toThrow()
    sheet.shut()
    b.settle()
    expect(go).not.toHaveBeenCalled()
    expect(b.at).toBe(0)
  })
})

describe('browserBackStack', () => {
  const fakeWindow = (top: 'self' | 'other' | 'forbidden') => {
    const win = { history: { state: null, pushState: vi.fn(), go: vi.fn() }, addEventListener: vi.fn() } as unknown as Window & { self: unknown; top: unknown }
    Object.defineProperty(win, 'self', { value: win })
    Object.defineProperty(win, 'top', top === 'forbidden' ? { get: () => { throw new Error('SecurityError') } } : { value: top === 'self' ? win : {} })
    return win
  }

  it('handles Back on a page of its own', () => {
    const win = fakeWindow('self')
    expect(browserBackStack(win)).not.toBeNull()
    expect(win.addEventListener).toHaveBeenCalledWith('popstate', expect.any(Function))
  })

  it('leaves Back to the page around it when the game is in a frame', () => {
    for (const top of ['other', 'forbidden'] as const) {
      const win = fakeWindow(top)
      expect(browserBackStack(win)).toBeNull()
      expect(win.addEventListener).not.toHaveBeenCalled()
    }
  })
})
