import { beforeAll, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import raw from './test/buildings.json'
import type { Building } from './data/schema'
import App, { preloadPages } from './App'
import type { LoadLeaderboard } from './api/leaderboard'
import type { SwipeSender } from './api/sender'
import type { BackStack } from './back/backStack'
import { buildingOfTheDay } from './game/featured'
import { DAILY_APPROVALS, DAILY_SEEN, deck, newState } from './game/game'
import { INTRO_KEY, STORAGE_KEY, memoryStorage, type KeyValue } from './game/storage'
import { INSTALL_TIP_KEY, type Installer, type InstallWay } from './install/install'
import type { Address } from './share/link'
import { fakeAudio } from './sound/fakeAudio'
import { SOUND_KEY, createSoundPlayer, type SoundPlayer } from './sound/player'

// The Leaderboards and You pages load on demand; with their code in hand they render at once.
beforeAll(async () => {
  await preloadPages()
})

const buildings = raw as Building[]
const fixed = new Date('2026-12-12T09:00:00')
const now = () => fixed
const order = deck(newState(fixed), buildings, fixed)
const never = () => 0.999
const always = () => 0
/** A device that has already seen the intro. */
const seenIntro = () => memoryStorage({ [INTRO_KEY]: '1' })

const SITE = 'https://curb-appeal.test/'
/** The page's address, held in memory. */
function fakeAddress(start = SITE): Address {
  let url = start
  return { href: () => url, replace: (next) => void (url = next) }
}

function setup(opts: { rand?: () => number; storage?: KeyValue; list?: Building[]; sender?: SwipeSender; leaderboards?: LoadLeaderboard; sound?: SoundPlayer; address?: Address; installer?: Installer; backStack?: BackStack; sharePages?: boolean } = {}) {
  const storage = opts.storage ?? seenIntro()
  const user = userEvent.setup()
  const utils = render(<App buildings={opts.list ?? buildings} storage={storage} rand={opts.rand ?? never} now={now} sender={opts.sender} leaderboards={opts.leaderboards} sound={opts.sound} address={opts.address ?? fakeAddress()} installer={opts.installer} backStack={opts.backStack} sharePages={opts.sharePages} />)
  return { user, storage, ...utils }
}

/**
 * Matches the innermost element whose whole text is `text`. The top bar wraps "left" and
 * "streak" in their own spans (hidden on narrow phones), which a plain getByText can't see through.
 */
function whole(text: string | RegExp) {
  const hit = (el: Element) => {
    const t = (el.textContent ?? '').replace(/\s+/g, ' ').trim()
    return typeof text === 'string' ? t === text : text.test(t)
  }
  return (_: string, el: Element | null) => !!el && hit(el) && !Array.from(el.children).some(hit)
}

/** A sound player that only writes down what it was asked to play. */
function recorder() {
  const played: string[] = []
  const sound: SoundPlayer = { play: (name) => void played.push(name), enabled: () => true, setEnabled: () => {}, unlock: () => {} }
  return { sound, played }
}

const topCardName = () => within(screen.getByRole('article', { name: order[0].name })).getByRole('heading')

describe('swiping', () => {
  it('shows the first building of the day', () => {
    setup()
    expect(topCardName()).toHaveTextContent(order[0].name)
    expect(screen.getByText(whole(`${DAILY_APPROVALS} approvals left`))).toBeInTheDocument()
  })

  it('approve and deny buttons advance the stack and save each decision', async () => {
    const { user, storage } = setup()
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    await user.click(screen.getByRole('button', { name: `Deny ${order[1].name}` }))
    expect(screen.getByRole('button', { name: `Approve ${order[2].name}` })).toBeInTheDocument()
    const saved = JSON.parse(storage.get(STORAGE_KEY)!)
    expect(saved.seenToday).toEqual([order[0].id, order[1].id])
    expect(saved.totals).toEqual({ approved: 1, denied: 1 })
    expect(screen.getByText(whole(`${DAILY_APPROVALS - 1} approvals left`))).toBeInTheDocument()
  })

  it('arrow keys swipe too', async () => {
    const { user } = setup()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('button', { name: `Deny ${order[1].name}` })).toBeInTheDocument()
  })

  it('keeps progress after a reload', async () => {
    const storage = seenIntro()
    const first = setup({ storage })
    await first.user.click(screen.getByRole('button', { name: `Deny ${order[0].name}` }))
    first.unmount()
    setup({ storage })
    expect(screen.getByRole('button', { name: `Deny ${order[1].name}` })).toBeInTheDocument()
  })
})

describe('reporting swipes for the leaderboards', () => {
  it('hands each decision to the sender, with whether it matched', async () => {
    const sender = { record: vi.fn(), flush: vi.fn(async () => {}) }
    const { user } = setup({ sender, rand: always })
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    await user.click(screen.getByRole('button', { name: 'Keep swiping' }))
    await user.click(screen.getByRole('button', { name: `Deny ${order[1].name}` }))
    expect(sender.record.mock.calls.map(([e]) => e)).toEqual([
      { building: order[0].id, direction: 'approve', matched: true, day: '2026-12-12' },
      { building: order[1].id, direction: 'deny', matched: false, day: '2026-12-12' },
    ])
  })

  it('tells the player on the You page, in plain words, what is counted and what stays on the device', async () => {
    const sender = { record: vi.fn(), flush: vi.fn(async () => {}) }
    const { user, unmount } = setup({ sender })
    await user.click(screen.getByRole('button', { name: 'You' }))
    expect(screen.getByText('Your swipes are counted for the leaderboards with nothing that says who you are: no name, no email. Your portfolio and dating profile stay on this device.')).toBeInTheDocument()
    unmount()

    // A build with no API counts nothing, and doesn't say it does.
    const plain = setup()
    await plain.user.click(screen.getByRole('button', { name: 'You' }))
    expect(screen.getByText('Your portfolio and dating profile stay on this device.')).toBeInTheDocument()
    expect(screen.queryByText(/counted for the leaderboards/)).not.toBeInTheDocument()
  })

  it("reports nothing for a swipe the game didn't allow", async () => {
    const sender = { record: vi.fn(), flush: vi.fn(async () => {}) }
    const state = { ...newState(fixed), seenToday: order.slice(0, DAILY_APPROVALS).map((b) => b.id), approvedToday: order.slice(0, DAILY_APPROVALS).map((b) => b.id), swipesToday: DAILY_APPROVALS }
    const { user } = setup({ sender, storage: memoryStorage({ [INTRO_KEY]: '1', [STORAGE_KEY]: JSON.stringify(state) }) })
    await user.keyboard('{ArrowRight}')
    expect(sender.record).not.toHaveBeenCalled()
  })
})

describe('leaderboards', () => {
  const empty: LoadLeaderboard = async (period, which) => ({ period, which, from: '2026-12-07', to: '2026-12-13', minSwipes: 20, buildings: [], neighborhoods: [], landUses: [] })
  const outOfApprovals = () => {
    const ids = order.slice(0, DAILY_APPROVALS).map((b) => b.id)
    return memoryStorage({ [INTRO_KEY]: '1', [STORAGE_KEY]: JSON.stringify({ ...newState(fixed), seenToday: ids, approvedToday: ids, swipesToday: ids.length }) })
  }

  it('opens from the tab bar, and the top bar leads back', async () => {
    const { user } = setup({ leaderboards: empty })
    await user.click(screen.getByRole('button', { name: 'Leaderboards' }))
    expect(screen.getByRole('heading', { name: 'Leaderboards' })).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Start swiping' }))
    expect(topCardName()).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Leaderboards' }))
    await user.click(screen.getByRole('button', { name: 'Curb Appeal, back to swiping' }))
    expect(topCardName()).toBeInTheDocument()
  })

  it('opens from the end-of-day screen', async () => {
    const { user } = setup({ leaderboards: empty, storage: outOfApprovals() })
    await user.click(screen.getByRole('button', { name: 'See the leaderboards' }))
    expect(screen.getByRole('heading', { name: 'Leaderboards' })).toBeInTheDocument()
  })

  it("marks the buildings already in the player's portfolio", async () => {
    const [mine, notMine] = order
    const board: LoadLeaderboard = async (period, which) => ({
      ...(await empty(period, which)),
      buildings: [{ building: notMine.id, approvals: 90, score: 0.6 }, { building: mine.id, approvals: 40, score: 0.5 }],
    })
    const storage = memoryStorage({ [INTRO_KEY]: '1', [STORAGE_KEY]: JSON.stringify({ ...newState(fixed), matches: [{ id: mine.id, at: '2026-12-10T18:00:00.000Z' }] }) })
    const { user } = setup({ leaderboards: board, storage })
    await user.click(screen.getByRole('button', { name: 'Leaderboards' }))
    const marks = await screen.findAllByText('In your portfolio')
    expect(marks).toHaveLength(1)
    expect(marks[0].closest('button')).toHaveTextContent(mine.name)
  })

  it('is nowhere to be found in a build without the API', async () => {
    const { user } = setup({ storage: outOfApprovals() })
    expect(screen.queryByRole('button', { name: /leaderboards/i })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'See your portfolio' }))
    expect(screen.queryByRole('button', { name: /leaderboards/i })).not.toBeInTheDocument()
  })
})

describe("a matched building's profile", () => {
  it('says when the player matched with it', async () => {
    const aWhileAgo = new Date(fixed.getFullYear(), fixed.getMonth(), fixed.getDate() - 9, 12)
    const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][aWhileAgo.getMonth()]
    const storage = memoryStorage({ [INTRO_KEY]: '1', [STORAGE_KEY]: JSON.stringify({ ...newState(fixed), matches: [{ id: order[0].id, at: aWhileAgo.toISOString() }] }) })
    const { user } = setup({ storage })
    await user.click(screen.getByRole('button', { name: 'Portfolio 1' }))
    await user.click(await screen.findByRole('button', { name: new RegExp(order[0].name) }))
    const sheet = screen.getByRole('dialog', { name: `${order[0].name} profile` })
    expect(within(sheet).getByText(`${order[0].neighborhood}, matched ${month} ${aWhileAgo.getDate()}`)).toBeInTheDocument()
  })

  it('says today right after a match', async () => {
    const { user } = setup({ rand: always })
    await user.click(screen.getByRole('button', { name: /^Approve / }))
    await user.click(screen.getByRole('button', { name: 'See portfolio' }))
    await user.click(await screen.findByRole('button', { name: new RegExp(order[0].name) }))
    expect(within(screen.getByRole('dialog', { name: `${order[0].name} profile` })).getByText(`${order[0].neighborhood}, matched today`)).toBeInTheDocument()
  })
})

describe("the browser tab's title", () => {
  it('follows the page and an open profile', async () => {
    const { user } = setup()
    expect(document.title).toBe('Curb Appeal')
    await user.click(screen.getByRole('button', { name: 'Full profile' }))
    expect(document.title).toBe(`${order[0].name} | Curb Appeal`)
    await user.click(screen.getByRole('button', { name: 'Close profile' }))
    expect(document.title).toBe('Curb Appeal')
    await user.click(screen.getByRole('button', { name: 'Portfolio' }))
    expect(document.title).toBe('Your portfolio | Curb Appeal')
    await user.click(screen.getByRole('button', { name: 'You' }))
    expect(document.title).toBe('You | Curb Appeal')
    await user.click(screen.getByRole('button', { name: 'Swipe' }))
    expect(document.title).toBe('Curb Appeal')
  })
})

describe("the phone's Back button", () => {
  /** Stands in for the browser's history: what is open, in the order it opened, and a Back press. */
  function phone() {
    const open: (() => void)[] = []
    const backStack: BackStack = {
      add(close) {
        open.push(close)
        return () => void open.splice(open.indexOf(close), 1)
      },
    }
    return { backStack, open, back: () => act(() => open.at(-1)?.()) }
  }
  const tab = () => within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('button').find((t) => t.getAttribute('aria-current') === 'page')!.textContent

  it('has nothing to close on the swiping page', () => {
    const { backStack, open } = phone()
    setup({ backStack })
    expect(open).toHaveLength(0)
  })

  it("closes a building's profile", async () => {
    const { backStack, open, back } = phone()
    const { user } = setup({ backStack })
    await user.click(screen.getByRole('button', { name: 'Full profile' }))
    expect(open).toHaveLength(1)
    back()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(open).toHaveLength(0)
    expect(topCardName()).toBeInTheDocument()
  })

  it('leaves nothing behind when a profile is closed with Escape', async () => {
    const { backStack, open } = phone()
    const { user } = setup({ backStack })
    await user.click(screen.getByRole('button', { name: 'Full profile' }))
    await user.keyboard('{Escape}')
    expect(open).toHaveLength(0)
  })

  it('closes the match screen, and the intro on a first visit', async () => {
    const { backStack, open, back } = phone()
    const { user } = setup({ backStack, rand: always, storage: memoryStorage() })
    expect(screen.getByRole('dialog', { name: 'How to play' })).toBeInTheDocument()
    back()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    expect(screen.getByRole('dialog', { name: "It's a match" })).toBeInTheDocument()
    back()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(open).toHaveLength(0)
  })

  it('goes from another page to Swipe, however many tabs were visited', async () => {
    const { backStack, open, back } = phone()
    const { user } = setup({ backStack })
    await user.click(screen.getByRole('button', { name: 'Portfolio' }))
    await user.click(screen.getByRole('button', { name: 'You' }))
    expect(open).toHaveLength(1)
    back()
    expect(tab()).toBe('Swipe')
    expect(open).toHaveLength(0)
  })

  it('closes a sheet first, then leaves the page under it', async () => {
    const { backStack, open, back } = phone()
    const storage = memoryStorage({ [INTRO_KEY]: '1', [STORAGE_KEY]: JSON.stringify({ ...newState(fixed), matches: [{ id: order[0].id, at: '2026-12-10T18:00:00.000Z' }] }) })
    const { user } = setup({ backStack, storage })
    await user.click(screen.getByRole('button', { name: 'Portfolio 1' }))
    await user.click(await screen.findByRole('button', { name: new RegExp(order[0].name) }))
    expect(screen.getByRole('dialog', { name: `${order[0].name} profile` })).toBeInTheDocument()
    expect(open).toHaveLength(2)
    back()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(tab()).toBe('Portfolio 1')
    back()
    expect(tab()).toBe('Swipe')
  })

  it('leaves the profile editor the way Cancel does, then the You page', async () => {
    const { backStack, open, back } = phone()
    const { user } = setup({ backStack })
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(await screen.findByRole('button', { name: 'Make your profile' }))
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
    expect(open).toHaveLength(2)
    back()
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Make your profile' })).toBeInTheDocument()
    back()
    expect(tab()).toBe('Swipe')
  })

  it('keeps the address in step when Back or Forward lands on an entry with a building in it', () => {
    let url = SITE
    let moved = () => {}
    const address: Address = { href: () => url, replace: (next) => void (url = next), onMove: (fn) => ((moved = fn), () => {}) }
    setup({ address })
    // Forward, onto the entry a closed profile left behind.
    url = `${SITE}?b=${order[2].id}`
    act(() => moved())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(url).toBe(SITE)
  })

  it('closes a profile opened by a link, then has nothing more to close', () => {
    const { backStack, open, back } = phone()
    const address = fakeAddress(`https://curb-appeal.test/?b=${order[3].id}`)
    setup({ backStack, address })
    expect(screen.getByRole('dialog', { name: `${order[3].name} profile` })).toBeInTheDocument()
    back()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(open).toHaveLength(0)
    expect(address.href()).toBe('https://curb-appeal.test/')
  })
})

describe('getting around', () => {
  const tabs = () => within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('button')
  const current = () => tabs().filter((t) => t.getAttribute('aria-current') === 'page').map((t) => t.textContent)

  it('has a tab for each page, and marks the one being shown', async () => {
    const { user } = setup({ leaderboards: async (period, which) => ({ period, which, from: '2026-12-07', to: '2026-12-13', minSwipes: 20, buildings: [], neighborhoods: [], landUses: [] }) })
    expect(tabs().map((t) => t.textContent)).toEqual(['Swipe', 'Portfolio', 'Leaderboards', 'You'])
    expect(current()).toEqual(['Swipe'])
    for (const [tab, heading] of [['Portfolio', 'Your portfolio'], ['Leaderboards', 'Leaderboards'], ['You', 'You']]) {
      await user.click(screen.getByRole('button', { name: tab }))
      expect(screen.getByRole('heading', { name: heading, level: 1 })).toBeInTheDocument()
      expect(current()).toEqual([tab])
    }
    await user.click(screen.getByRole('button', { name: 'Swipe' }))
    expect(topCardName()).toBeInTheDocument()
  })

  it('gives the swiping page a main heading too, for screen readers', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'Buildings to swipe', level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Buildings to swipe' })).toBeInTheDocument()
  })

  it('has no leaderboards tab in a build without the API', () => {
    setup()
    expect(tabs().map((t) => t.textContent)).toEqual(['Swipe', 'Portfolio', 'You'])
  })

  it('counts the portfolio on its tab once there is a match', async () => {
    const { user } = setup({ rand: always })
    expect(screen.getByRole('button', { name: 'Portfolio' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    await user.click(screen.getByRole('button', { name: 'Keep swiping' }))
    expect(screen.getByRole('button', { name: 'Portfolio 1' })).toBeInTheDocument()
  })

  it('shows how to play again from the You page, then goes back to swiping', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(screen.getByRole('button', { name: 'Show me' }))
    const intro = screen.getByRole('dialog', { name: 'How to play' })
    expect(intro).toHaveTextContent('Step 1 of 3')
    await user.click(within(intro).getByRole('button', { name: 'Skip' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(topCardName()).toBeInTheDocument()
  })

  it('keeps settings and starting over on the You page, not the portfolio', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Portfolio' }))
    expect(screen.queryByRole('button', { name: 'Reset progress' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Saved on this device/)).not.toBeInTheDocument() // no sign-in in this build
    await user.click(screen.getByRole('button', { name: 'You' }))
    expect(screen.getByRole('button', { name: 'Reset progress' })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: /Sound effects/ })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'BuildSD account' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'BuildSD' })).toHaveAttribute('href', 'https://buildsd.org/')
  })
})

describe('motion', () => {
  const topSlot = () => screen.getByRole('article', { name: order[0].name }).closest('.slot')!

  it('hints at swiping for a player who has never swiped, until they touch the card', async () => {
    const { user } = setup()
    expect(topSlot()).toHaveClass('is-hinting')
    await user.pointer({ keys: '[MouseLeft>]', target: topSlot() })
    expect(topSlot()).not.toHaveClass('is-hinting')
  })

  it('waits for the intro to close before hinting, and stops after the first decision', async () => {
    const { user } = setup({ storage: memoryStorage() })
    expect(topSlot()).not.toHaveClass('is-hinting')
    await user.click(screen.getByRole('button', { name: 'Skip' }))
    expect(topSlot()).toHaveClass('is-hinting')
    await user.click(screen.getByRole('button', { name: `Deny ${order[0].name}` }))
    expect(screen.getByRole('article', { name: order[1].name }).closest('.slot')).not.toHaveClass('is-hinting')
  })

  it('does not hint to a player who has swiped before', () => {
    const state = { ...newState(fixed), totals: { approved: 0, denied: 3 } }
    setup({ storage: memoryStorage({ [INTRO_KEY]: '1', [STORAGE_KEY]: JSON.stringify(state) }) })
    expect(topSlot()).not.toHaveClass('is-hinting')
  })

  it('the approvals counter ticks when it changes, not when the page loads', async () => {
    const { user } = setup()
    const counter = () => screen.getByText(whole(/^\d+ approvals? left$/)).querySelector('.status-main')!
    expect(counter()).not.toHaveClass('tick')
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    expect(counter()).toHaveClass('tick')
  })

  it('throws more confetti for a rarer match, and hides it from screen readers', async () => {
    const pieces = async (rarity: Building['rarity']) => {
      const list = buildings.map((b) => ({ ...b, rarity }))
      const { user, unmount } = setup({ rand: always, list })
      await user.click(screen.getByRole('button', { name: /^Approve / }))
      const confetti = screen.getByRole('dialog', { name: "It's a match" }).querySelector('.confetti')!
      expect(confetti).toHaveAttribute('aria-hidden', 'true')
      const count = confetti.children.length
      unmount()
      return count
    }
    const common = await pieces('common')
    const landmark = await pieces('landmark')
    expect(common).toBeGreaterThan(0)
    expect(landmark).toBeGreaterThan(common)
  })
})

describe('matches', () => {
  it('celebrates a match and adds it to the portfolio', async () => {
    const { user } = setup({ rand: always })
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    const dialog = screen.getByRole('dialog', { name: "It's a match" })
    expect(dialog).toHaveTextContent(`${order[0].name} approved you back`)
    await user.click(within(dialog).getByRole('button', { name: 'See portfolio' }))
    expect(screen.getByRole('heading', { name: 'Your portfolio' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: new RegExp(order[0].name) })).toBeInTheDocument()
  })

  it('shows an empty portfolio with a way back', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Portfolio' }))
    expect(screen.getByText('No matches yet')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Start swiping' }))
    expect(topCardName()).toBeInTheDocument()
  })
})

describe('chatting with a match', () => {
  it('opens from the match screen, keeps the replies picked, and picks up again from the profile', async () => {
    const { user, storage } = setup({ rand: always })
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    await user.click(within(screen.getByRole('dialog', { name: "It's a match" })).getByRole('button', { name: 'Say hi' }))
    const chat = screen.getByRole('dialog', { name: `Chat with ${order[0].name}` })
    expect(screen.queryByRole('dialog', { name: "It's a match" })).not.toBeInTheDocument()
    const first = within(chat).getAllByRole('button').filter((b) => b.classList.contains('reply'))
    expect(first).toHaveLength(3)
    await user.click(first[0])
    expect(JSON.parse(storage.get('curb-appeal:chats')!)).toEqual({ [order[0].id]: { picks: [0], finished: [], read: 1 } })
    await user.click(within(chat).getByRole('button', { name: 'Close chat' }))
    expect(screen.queryByRole('dialog', { name: /^Chat with/ })).not.toBeInTheDocument()

    // From the portfolio, the building's profile leads back into the same chat.
    await user.click(screen.getByRole('button', { name: 'Portfolio 1' }))
    await user.click(screen.getByRole('button', { name: new RegExp(order[0].name) }))
    await user.click(screen.getByRole('button', { name: 'Continue your chat' }))
    const again = screen.getByRole('dialog', { name: `Chat with ${order[0].name}` })
    expect(within(again).getByRole('log')).toHaveTextContent(`You: ${first[0].textContent}`)
  })

  it('shows a new message on the portfolio tile until the chat is opened', async () => {
    const { user } = setup({ rand: always })
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    await user.click(within(screen.getByRole('dialog', { name: "It's a match" })).getByRole('button', { name: 'See portfolio' }))
    const tile = screen.getByRole('button', { name: new RegExp(order[0].name) })
    expect(tile).toHaveTextContent('New message')
    await user.click(tile)
    await user.click(screen.getByRole('button', { name: /Read their message/ }))
    await user.click(screen.getByRole('button', { name: 'Close chat' }))
    expect(screen.getByRole('button', { name: new RegExp(order[0].name) })).not.toHaveTextContent('New message')
  })

  it('puts a dot on the Portfolio tab while a match has a message waiting', async () => {
    const { user } = setup({ rand: always })
    expect(document.querySelector('.tab-news')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    await user.click(within(screen.getByRole('dialog', { name: "It's a match" })).getByRole('button', { name: 'Keep swiping' }))
    expect(document.querySelector('.tab-news')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Portfolio 1' })).toHaveAccessibleDescription('A match sent you a message')
    await user.click(screen.getByRole('button', { name: 'Portfolio 1' }))
    await user.click(screen.getByRole('button', { name: new RegExp(order[0].name) }))
    await user.click(screen.getByRole('button', { name: /Read their message/ }))
    await user.click(screen.getByRole('button', { name: 'Close chat' }))
    expect(document.querySelector('.tab-news')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Portfolio 1' })).not.toHaveAccessibleDescription()
  })

  it('offers no chat on a building that isn’t a match', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Full profile' }))
    expect(screen.getByRole('dialog', { name: `${order[0].name} profile` })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Read their message|Continue your chat|See your chat/ })).not.toBeInTheDocument()
  })

  it('turns off the swipe keys while the chat is open', async () => {
    const { user } = setup({ rand: always })
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    await user.click(within(screen.getByRole('dialog', { name: "It's a match" })).getByRole('button', { name: 'Say hi' }))
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    await user.click(screen.getByRole('button', { name: 'Close chat' }))
    // Still on the second building: the arrow key didn't approve it behind the chat.
    expect(screen.getByRole('article', { name: order[1].name })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Portfolio 1' })).toBeInTheDocument()
  })

  it('goes away with the matches when progress is reset', async () => {
    const { user, storage } = setup({ rand: always })
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    await user.click(within(screen.getByRole('dialog', { name: "It's a match" })).getByRole('button', { name: 'Say hi' }))
    await user.click(screen.getByRole('button', { name: 'Close chat' }))
    expect(storage.get('curb-appeal:chats')).not.toBeNull()
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(screen.getByRole('button', { name: 'Reset progress' }))
    await user.click(screen.getByRole('button', { name: 'Tap again to remove all matches' }))
    expect(storage.get('curb-appeal:chats')).toBeNull()
  })
})

describe('the New tag on today\'s matches', () => {
  async function matchAndOpenPortfolio() {
    const opened = setup({ rand: always })
    await opened.user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    await opened.user.click(within(screen.getByRole('dialog', { name: "It's a match" })).getByRole('button', { name: 'See portfolio' }))
    return opened
  }
  const tile = () => screen.getByRole('button', { name: new RegExp(order[0].name) })
  const isNew = () => !!tile().querySelector('.tile-new')

  it('goes once the building\'s profile has been opened, and stays gone after a reload', async () => {
    const { user, storage, unmount } = await matchAndOpenPortfolio()
    expect(isNew()).toBe(true)
    await user.click(tile())
    await user.click(screen.getByRole('button', { name: 'Close profile' }))
    expect(isNew()).toBe(false)
    expect(JSON.parse(storage.get('curb-appeal:seen-today')!).ids).toEqual([order[0].id])

    unmount()
    const again = setup({ storage })
    await again.user.click(screen.getByRole('button', { name: 'Portfolio 1' }))
    expect(isNew()).toBe(false)
  })

  it('stays on a building whose profile was opened before the match', async () => {
    const { user } = setup({ rand: always })
    await user.click(screen.getByRole('button', { name: 'Full profile' }))
    await user.click(screen.getByRole('button', { name: 'Close profile' }))
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    await user.click(within(screen.getByRole('dialog', { name: "It's a match" })).getByRole('button', { name: 'See portfolio' }))
    expect(isNew()).toBe(true)
  })

  it('is forgotten when progress is reset', async () => {
    const { user, storage } = await matchAndOpenPortfolio()
    await user.click(tile())
    await user.click(screen.getByRole('button', { name: 'Close profile' }))
    expect(storage.get('curb-appeal:seen-today')).not.toBeNull()
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(screen.getByRole('button', { name: 'Reset progress' }))
    await user.click(screen.getByRole('button', { name: 'Tap again to remove all matches' }))
    expect(storage.get('curb-appeal:seen-today')).toBeNull()
  })
})

describe('retired buildings', () => {
  it('ignores a saved match with a building that is no longer in the game', async () => {
    const saved = { ...newState(fixed), matches: [{ id: 'a-building-that-was-removed', at: fixed.toISOString() }, { id: order[0].id, at: fixed.toISOString() }] }
    const { user } = setup({ storage: memoryStorage({ [INTRO_KEY]: '1', [STORAGE_KEY]: JSON.stringify(saved) }) })
    await user.click(screen.getByRole('button', { name: 'Portfolio 1' }))
    expect(screen.getByRole('button', { name: new RegExp(order[0].name) })).toBeInTheDocument()
    expect(screen.queryByText(/a-building-that-was-removed/)).not.toBeInTheDocument()
  })
})

describe('limits', () => {
  const lots = (n: number) => Array.from({ length: n }, (_, i) => ({ ...buildings[0], id: `b-${i}`, name: `Building ${i}` }))

  it('denying is free, and the card counter keeps track', async () => {
    const { user } = setup({ list: lots(DAILY_SEEN + 10) })
    expect(screen.getByText(`Building 1 of ${DAILY_SEEN} today. Denying is free.`)).toBeInTheDocument()
    for (let i = 0; i < 12; i++) await user.keyboard('{ArrowLeft}')
    expect(screen.getByText(whole(`${DAILY_APPROVALS} approvals left`))).toBeInTheDocument()
    // Right after a denial the reminder makes room for the Undo button.
    expect(screen.getByText(`Building 13 of ${DAILY_SEEN} today.`)).toBeInTheDocument()
  })

  it('ends the day with a countdown when approvals run out', async () => {
    const { user } = setup({ list: lots(DAILY_APPROVALS + 5) })
    for (let i = 0; i < DAILY_APPROVALS - 1; i++) await user.keyboard('{ArrowRight}')
    expect(screen.getByText(whole('1 approval left'))).toBeInTheDocument()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('heading', { name: "That's all your approvals for today" })).toBeInTheDocument()
    expect(screen.getByText('15h 0m')).toBeInTheDocument()
    expect(screen.getByText(whole('0 approvals left'))).toBeInTheDocument()
  })

  it("sums up the day when it ends: approvals, denials, today's matches and the streak", async () => {
    // Every approval matches here, so the day ends with ten matches after two denials.
    const { user } = setup({ rand: always })
    await user.keyboard('{ArrowLeft}{ArrowLeft}')
    const leftAfterDenials = buildings.length - 2
    for (let i = 0; i < Math.min(DAILY_APPROVALS, leftAfterDenials); i++) {
      await user.click(screen.getByRole('button', { name: /^Approve / }))
      await user.click(screen.getByRole('button', { name: 'Keep swiping' }))
    }
    const today = within(screen.getByRole('region', { name: 'Today' }))
    const figure = (label: string) => within(today.getByText(label, { selector: 'dt' }).parentElement!).getByRole('definition')
    expect(figure('approved')).toHaveTextContent(String(leftAfterDenials))
    expect(figure('denied')).toHaveTextContent('2')
    expect(figure('matches')).toHaveTextContent(String(leftAfterDenials))
    // Five of today's matches get a picture; the rest are counted.
    const matches = within(today.getByRole('list', { name: "Today's matches" }))
    expect(matches.getAllByRole('button')).toHaveLength(5)
    expect(matches.getByText(`+${leftAfterDenials - 5}`)).toBeInTheDocument()
    expect(screen.getByText('1-day streak.')).toBeInTheDocument()
    expect(screen.getByText(/Swipe tomorrow to make it 2\./)).toBeInTheDocument()

    // A match's picture opens that building's profile.
    await user.click(matches.getByRole('button', { name: order[2].name }))
    expect(within(screen.getByRole('dialog')).getByRole('heading', { name: order[2].name })).toBeInTheDocument()
  })

  it("doesn't promise tomorrow's streak when there was nothing left to swipe today", () => {
    // Every building is already matched, so today can't count towards yesterday's streak.
    const state = { ...newState(fixed), matches: buildings.map((b) => ({ id: b.id, at: '2026-12-10T18:00:00.000Z' })), streak: { count: 4, lastDay: '2026-12-11' } }
    setup({ storage: memoryStorage({ [INTRO_KEY]: '1', [STORAGE_KEY]: JSON.stringify(state) }) })
    expect(screen.getByRole('heading', { name: "You've seen every building for today" })).toBeInTheDocument()
    expect(screen.queryByText(/Swipe tomorrow/)).not.toBeInTheDocument()
  })

  it('has no pictures or streak line on a day with no matches and no streak', () => {
    const ids = order.slice(0, DAILY_APPROVALS).map((b) => b.id)
    const state = { ...newState(fixed), seenToday: ids, approvedToday: ids, swipesToday: ids.length }
    setup({ storage: memoryStorage({ [INTRO_KEY]: '1', [STORAGE_KEY]: JSON.stringify(state) }) })
    expect(screen.getByRole('region', { name: 'Today' })).toHaveTextContent('approved10denied0matches0')
    expect(screen.queryByRole('list', { name: "Today's matches" })).not.toBeInTheDocument()
    expect(screen.queryByText(/streak\./)).not.toBeInTheDocument()
  })

  it('ends the day after the daily number of buildings, and says how many approvals went unused', async () => {
    const { user } = setup({ list: lots(DAILY_SEEN + 10) })
    await user.keyboard('{ArrowRight}')
    for (let i = 1; i < DAILY_SEEN; i++) await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('heading', { name: `You've seen today's ${DAILY_SEEN} buildings` })).toBeInTheDocument()
    expect(screen.getByText(/You had 9 approvals left\. They don't carry over/)).toBeInTheDocument()
  })

  it('counts up to the buildings available when there are fewer than the daily limit', () => {
    setup({ list: lots(6) })
    expect(screen.getByText('Building 1 of 6 today. Denying is free.')).toBeInTheDocument()
  })

  it('says so when every building has been seen', async () => {
    const { user } = setup({ list: buildings.slice(0, 2) })
    await user.keyboard('{ArrowLeft}')
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByText("You've seen every building for today")).toBeInTheDocument()
  })
})

describe('profile', () => {
  it('opens the full profile with prompts and specs, and closes with Escape', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Full profile' }))
    const sheet = screen.getByRole('dialog', { name: `${order[0].name} profile` })
    expect(sheet).toHaveTextContent(order[0].prompts[0].answer)
    expect(sheet).toHaveTextContent('made-up sample building')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens with the Up arrow, and the arrows decide nothing while it is open', async () => {
    const { sound, played } = recorder()
    const { user } = setup({ sound })
    await user.keyboard('{ArrowUp}')
    expect(screen.getByRole('dialog', { name: `${order[0].name} profile` })).toBeInTheDocument()
    expect(played).toEqual(['tap'])
    await user.keyboard('{ArrowUp}{ArrowLeft}{ArrowRight}')
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    // Still the first card, with nothing spent.
    expect(topCardName()).toBeInTheDocument()
    expect(screen.getByText(whole(`${DAILY_APPROVALS} approvals left`))).toBeInTheDocument()
  })

  it('opens once when the Up arrow is held down', async () => {
    const { sound, played } = recorder()
    setup({ sound })
    fireEvent.keyDown(window, { key: 'ArrowUp', repeat: true })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    expect(screen.getByRole('dialog', { name: `${order[0].name} profile` })).toBeInTheDocument()
    expect(played).toEqual(['tap'])
  })

  it('does not open with the Up arrow while a card is flying away', async () => {
    // With motion on, a decided card takes a moment to leave.
    const reduced = window.matchMedia
    window.matchMedia = ((query: string) => ({ ...reduced(query), matches: false })) as typeof window.matchMedia
    try {
      const { user } = setup()
      await user.keyboard('{ArrowLeft}{ArrowUp}')
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      // Once the next card is on top, the key works again, and opens that card.
      await screen.findByRole('button', { name: `Deny ${order[1].name}` })
      await user.keyboard('{ArrowUp}')
      expect(screen.getByRole('dialog', { name: `${order[1].name} profile` })).toBeInTheDocument()
    } finally {
      window.matchMedia = reduced
    }
  })

  it('shows the Up arrow on the Full profile button without changing its name', () => {
    setup()
    const button = screen.getByRole('button', { name: 'Full profile' })
    expect(button.querySelector('.keycap')).toHaveTextContent('↑')
    expect(button.querySelector('.keycap')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('reset', () => {
  it('asks for a second tap before removing matches', async () => {
    const { user } = setup({ rand: always })
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    await user.click(screen.getByRole('button', { name: 'Keep swiping' }))
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(screen.getByRole('button', { name: 'Reset progress' }))
    expect(screen.getByRole('button', { name: 'Portfolio 1' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tap again to remove all matches' }))
    expect(screen.getByText(whole(`${DAILY_APPROVALS} approvals left`))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Portfolio' })).toBeInTheDocument()
    expect(topCardName()).toBeInTheDocument()
  })
})

describe('first-visit intro', () => {
  it('walks through three screens on the first visit, then never again', async () => {
    const storage = memoryStorage()
    const first = setup({ storage })
    const intro = screen.getByRole('dialog', { name: 'How to play' })
    expect(intro).toHaveTextContent('Step 1 of 3')
    expect(intro).toHaveTextContent('Swipe right to approve')
    await first.user.click(within(intro).getByRole('button', { name: 'Next' }))
    expect(intro).toHaveTextContent('It has to approve you back')
    expect(intro).toHaveTextContent('Landmark 10%')
    await first.user.click(within(intro).getByRole('button', { name: 'Next' }))
    expect(intro).toHaveTextContent('Denying is free')
    expect(intro).toHaveTextContent(`You get ${DAILY_APPROVALS} approvals a day`)
    expect(intro).toHaveTextContent(`up to ${DAILY_SEEN} buildings a day`)
    expect(within(intro).queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument()
    await first.user.click(within(intro).getByRole('button', { name: 'Start swiping' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(storage.get(INTRO_KEY)).toBe('1')
    first.unmount()

    setup({ storage })
    expect(screen.queryByRole('dialog', { name: 'How to play' })).not.toBeInTheDocument()
  })

  it('can be skipped, and swiping keys wait until it is closed', async () => {
    const { user, storage } = setup({ storage: memoryStorage() })
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByText(whole(`${DAILY_APPROVALS} approvals left`))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(storage.get(INTRO_KEY)).toBe('1')
    await user.keyboard('{ArrowRight}')
    expect(screen.getByText(whole(`${DAILY_APPROVALS - 1} approvals left`))).toBeInTheDocument()
  })

  it('closes with Escape and counts as seen', async () => {
    const { user, storage } = setup({ storage: memoryStorage() })
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(storage.get(INTRO_KEY)).toBe('1')
  })

  it('is not shown to players who already have progress saved', () => {
    setup({ storage: memoryStorage({ [STORAGE_KEY]: JSON.stringify(newState(fixed)) }) })
    expect(screen.queryByRole('dialog', { name: 'How to play' })).not.toBeInTheDocument()
  })
})

describe('streak', () => {
  const saved = (streak: { count: number; lastDay: string }) =>
    memoryStorage({ [STORAGE_KEY]: JSON.stringify({ ...newState(fixed), streak }) })

  it('shows nothing before the first swipe, then a 1-day streak', async () => {
    const { user } = setup()
    expect(screen.queryByText(whole(/day streak/))).not.toBeInTheDocument()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByText(whole(/1-day streak/))).toBeInTheDocument()
  })

  it('grows when swiping the day after, with a reminder until then', async () => {
    const { user } = setup({ storage: saved({ count: 2, lastDay: '2026-12-11' }) })
    expect(screen.getByText(whole(/2-day streak/))).toHaveTextContent('swipe today to keep it')
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByText(whole(/3-day streak/))).not.toHaveTextContent('keep it')
  })

  it('is gone after a skipped day', () => {
    setup({ storage: saved({ count: 5, lastDay: '2026-12-10' }) })
    expect(screen.queryByText(whole(/day streak/))).not.toBeInTheDocument()
  })

  it('is called a full week at the end of its seventh day, with a brighter closing sound', async () => {
    const { sound, played } = recorder()
    const { user } = setup({ sound, storage: saved({ count: 6, lastDay: '2026-12-11' }) })
    for (let i = 0; i < DAILY_APPROVALS; i++) await user.click(screen.getByRole('button', { name: /^Approve / }))
    expect(screen.getByText('7 days in a row: a full week.')).toBeInTheDocument()
    expect(screen.getByText(whole(/Swipe tomorrow to make it 8\./))).toBeInTheDocument()
    expect(played.slice(-2)).toEqual(['approve', 'success'])
    expect(played).not.toContain('dayOver')
  })

  it('reads as before on an ordinary day', async () => {
    const { sound, played } = recorder()
    const { user } = setup({ sound, storage: saved({ count: 7, lastDay: '2026-12-11' }) })
    for (let i = 0; i < DAILY_APPROVALS; i++) await user.click(screen.getByRole('button', { name: /^Approve / }))
    expect(screen.getByText('8-day streak.')).toBeInTheDocument()
    expect(screen.queryByText(/days in a row/)).not.toBeInTheDocument()
    expect(played.slice(-2)).toEqual(['approve', 'dayOver'])
  })
})

describe('share', () => {
  it('shows the outcome after sharing a match', async () => {
    const { MatchScreen } = await import('./components/MatchScreen')
    const user = userEvent.setup()
    const share = vi.fn().mockResolvedValue('downloaded')
    render(<MatchScreen building={order[0]} link={`${SITE}?b=${order[0].id}`} onKeepSwiping={() => {}} onPortfolio={() => {}} share={share} />)
    await user.click(screen.getByRole('button', { name: 'Share' }))
    // The link that opens the building goes out with the image.
    expect(share).toHaveBeenCalledWith(order[0], expect.any(Function), `${SITE}?b=${order[0].id}`, false)
    expect(screen.getByRole('status')).toHaveTextContent('Image saved')
  })
})

describe('building of the day', () => {
  it('is named on the match screen when you match with it, and only then', async () => {
    const { user } = setup({ rand: always })
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    expect(within(screen.getByRole('dialog', { name: "It's a match" })).getByText('Building of the day')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Keep swiping' }))
    await user.click(screen.getByRole('button', { name: `Approve ${order[1].name}` }))
    expect(within(screen.getByRole('dialog', { name: "It's a match" })).queryByText('Building of the day')).not.toBeInTheDocument()
  })

  const featured = buildingOfTheDay(buildings, '2026-12-12')!
  const card = (name: string) => screen.getByRole('article', { name })

  it('opens the deck wearing its tag, and no other card wears one', async () => {
    const { user } = setup()
    expect(order[0].id).toBe(featured.id)
    expect(within(card(featured.name)).getByText('Building of the day')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: `Deny ${featured.name}` }))
    expect(screen.queryByText('Building of the day')).not.toBeInTheDocument()
  })

  it('says so in its full profile, and not in any other', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Full profile' }))
    const sheet = screen.getByRole('dialog', { name: `${featured.name} profile` })
    expect(within(sheet).getByText("First in everyone's deck today.")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close profile' }))
    await user.click(screen.getByRole('button', { name: `Deny ${featured.name}` }))
    await user.click(screen.getByRole('button', { name: 'Full profile' }))
    expect(screen.queryByText("First in everyone's deck today.")).not.toBeInTheDocument()
  })

  it('is not shown to a player who already matched with it', () => {
    const state = { ...newState(fixed), matches: [{ id: featured.id, at: '2026-12-10T18:00:00.000Z' }] }
    setup({ storage: memoryStorage({ [INTRO_KEY]: '1', [STORAGE_KEY]: JSON.stringify(state) }) })
    expect(screen.queryByRole('article', { name: featured.name })).not.toBeInTheDocument()
    expect(screen.queryByText('Building of the day')).not.toBeInTheDocument()
  })

  it('keeps its tag when Undo brings it back', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: `Deny ${featured.name}` }))
    await user.click(screen.getByRole('button', { name: /^Undo denying/ }))
    expect(within(card(featured.name)).getByText('Building of the day')).toBeInTheDocument()
  })
})

describe('second thoughts: undoing a denial', () => {
  const lots = (n: number) => Array.from({ length: n }, (_, i) => ({ ...buildings[0], id: `b-${i}`, name: `Building ${i}` }))
  const undoButton = (name: string) => screen.getByRole('button', { name: `Undo denying ${name}. You get one undo a day.` })
  const noUndo = () => expect(screen.queryByRole('button', { name: /^Undo/ })).not.toBeInTheDocument()

  it('brings the denied building back on top', async () => {
    const { user, storage } = setup()
    noUndo()
    await user.click(screen.getByRole('button', { name: `Deny ${order[0].name}` }))
    await user.click(undoButton(order[0].name))
    expect(topCardName()).toHaveTextContent(order[0].name)
    expect(screen.getByText("Back on top. That was today's undo.")).toBeInTheDocument()
    expect(document.querySelector('.slot-top')).toHaveClass('is-returning')
    noUndo()
    // The button that was pressed is gone, so keyboard focus moves on rather than being lost.
    expect(screen.getByRole('button', { name: 'Full profile' })).toHaveFocus()
    const saved = JSON.parse(storage.get(STORAGE_KEY)!)
    expect(saved.undo).toEqual({ day: '2026-12-12', id: order[0].id })
    expect(saved.seenToday).toEqual([order[0].id])
  })

  it('answers to the Z key on a computer, with Ctrl or Cmd or without', async () => {
    const { user } = setup()
    const onTop = () => document.querySelector('.slot-top h2')
    await user.keyboard('z')
    expect(onTop()).toHaveTextContent(order[0].name)
    await user.keyboard('{ArrowLeft}')
    expect(onTop()).toHaveTextContent(order[1].name)
    await user.keyboard('z')
    expect(onTop()).toHaveTextContent(order[0].name)
    expect(screen.getByText("Back on top. That was today's undo.")).toBeInTheDocument()
    // Once a day, by key as by button.
    await user.keyboard('{ArrowLeft}')
    await user.keyboard('{Control>}z{/Control}')
    expect(onTop()).toHaveTextContent(order[1].name)
    noUndo()
  })

  it('leaves the Z key alone while a dialog is open', async () => {
    const { user } = setup()
    const onTop = () => document.querySelector('.slot-top h2')
    await user.keyboard('{ArrowLeft}')
    await user.click(screen.getByRole('button', { name: 'Full profile' }))
    await user.keyboard('z')
    await user.keyboard('{Escape}')
    expect(onTop()).toHaveTextContent(order[1].name)
    await user.keyboard('{Meta>}z{/Meta}')
    expect(onTop()).toHaveTextContent(order[0].name)
  })

  it('is not offered after an approval, so nobody can try again for a match', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    noUndo()
    // Nor for an earlier denial once another swipe has followed it.
    await user.click(screen.getByRole('button', { name: `Deny ${order[1].name}` }))
    await user.click(screen.getByRole('button', { name: `Approve ${order[2].name}` }))
    noUndo()
  })

  it('works once a day', async () => {
    const { user } = setup()
    await user.keyboard('{ArrowLeft}')
    await user.click(undoButton(order[0].name))
    await user.keyboard('{ArrowLeft}')
    noUndo()
    await user.keyboard('{ArrowLeft}')
    noUndo()
    expect(screen.getByText(`Building 3 of ${buildings.length} today. Denying is free.`)).toBeInTheDocument()
  })

  it('approving the building this time costs an approval, can match, and is reported', async () => {
    const sender = { record: vi.fn(), flush: vi.fn(async () => {}) }
    const { user, storage } = setup({ sender, rand: always })
    await user.click(screen.getByRole('button', { name: `Deny ${order[0].name}` }))
    await user.click(undoButton(order[0].name))
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    expect(screen.getByRole('dialog', { name: "It's a match" })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Keep swiping' }))
    expect(screen.getByText(whole(`${DAILY_APPROVALS - 1} approvals left`))).toBeInTheDocument()
    expect(screen.getByText(`Building 2 of ${buildings.length} today. Denying is free.`)).toBeInTheDocument()
    expect(sender.record.mock.calls.map(([e]) => e)).toEqual([
      { building: order[0].id, direction: 'deny', matched: false, day: '2026-12-12' },
      { building: order[0].id, direction: 'approve', matched: true, day: '2026-12-12' },
    ])
    const saved = JSON.parse(storage.get(STORAGE_KEY)!)
    expect(saved.seenToday).toEqual([order[0].id])
    expect(saved.matches.map((m: { id: string }) => m.id)).toEqual([order[0].id])
  })

  it("doesn't use up another of the day's buildings", async () => {
    const { user } = setup({ list: lots(DAILY_SEEN + 10) })
    for (let i = 0; i < 3; i++) await user.keyboard('{ArrowLeft}')
    expect(screen.getByText(`Building 4 of ${DAILY_SEEN} today.`)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Undo denying/ }))
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByText(`Building 4 of ${DAILY_SEEN} today. Denying is free.`)).toBeInTheDocument()
  })

  it("brings back the day's last building from the end-of-day screen", async () => {
    const { user } = setup({ list: lots(DAILY_SEEN + 10) })
    for (let i = 0; i < DAILY_SEEN; i++) await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('heading', { name: `You've seen today's ${DAILY_SEEN} buildings` })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Undo denying Building \d+\./ }))
    expect(screen.getByText("Back on top. That was today's undo.")).toBeInTheDocument()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('heading', { name: `You've seen today's ${DAILY_SEEN} buildings` })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Today' })).toHaveTextContent(`approved1denied${DAILY_SEEN - 1}`)
    noUndo()
  })

  it('and from the screen that says every building has been seen', async () => {
    const { user } = setup({ list: buildings.slice(0, 2) })
    await user.keyboard('{ArrowLeft}')
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByText("You've seen every building for today")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Undo denying/ }))
    expect(screen.getByRole('button', { name: /^Approve / })).toBeInTheDocument()
    expect(screen.getByText("Back on top. That was today's undo.")).toBeInTheDocument()
  })

  it('is not offered when the day ended on an approval', async () => {
    const { user } = setup({ list: lots(DAILY_APPROVALS + 5) })
    await user.keyboard('{ArrowLeft}')
    for (let i = 0; i < DAILY_APPROVALS; i++) await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('heading', { name: "That's all your approvals for today" })).toBeInTheDocument()
    noUndo()
  })

  it('tells screen readers which building came back', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: `Deny ${order[0].name}` }))
    await user.click(undoButton(order[0].name))
    expect(document.querySelector('.announcer')).toHaveTextContent(`${order[0].name}, ${order[0].neighborhood}, is back on top. That was today's undo.`)
  })

  it('is still on offer after the page is reopened', async () => {
    const first = setup()
    await first.user.click(screen.getByRole('button', { name: `Deny ${order[0].name}` }))
    first.unmount()
    setup({ storage: first.storage })
    expect(undoButton(order[0].name)).toBeInTheDocument()
  })
})

describe('announcements for screen readers', () => {
  const said = () => document.querySelector('.announcer')!

  it('is a polite live region that starts empty', () => {
    setup()
    expect(said()).toHaveAttribute('aria-live', 'polite')
    expect(said()).toHaveAttribute('aria-atomic', 'true')
    expect(said()).toBeEmptyDOMElement()
  })

  it('says what each swipe did and which building is next', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: `Deny ${order[0].name}` }))
    expect(said()).toHaveTextContent(`Denied ${order[0].name}. Next: ${order[1].name}, ${order[1].neighborhood}.`)
    await user.click(screen.getByRole('button', { name: `Approve ${order[1].name}` }))
    expect(said()).toHaveTextContent(`Approved ${order[1].name}. No match this time. ${DAILY_APPROVALS - 1} approvals left. Next: ${order[2].name}, ${order[2].neighborhood}.`)
    await user.keyboard('{ArrowLeft}')
    expect(said()).toHaveTextContent(`Denied ${order[2].name}. Next: ${order[3].name}, ${order[3].neighborhood}.`)
  })

  it('announces a match', async () => {
    const { user } = setup({ rand: always })
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    expect(said()).toHaveTextContent(`Approved ${order[0].name}. It's a match: it approved you back. ${DAILY_APPROVALS - 1} approvals left. Next: ${order[1].name}`)
  })

  it('announces the end of the day: out of approvals, or out of buildings', async () => {
    const many = Array.from({ length: DAILY_APPROVALS + 2 }, (_, i) => ({ ...buildings[i % buildings.length], id: `b${i}`, name: `Building ${i}` }))
    const out = setup({ list: many })
    for (let i = 0; i < DAILY_APPROVALS; i++) await out.user.click(screen.getByRole('button', { name: /^Approve / }))
    expect(said()).toHaveTextContent(/^Approved Building \d+\. No match this time\. That's all your approvals for today\.$/)
    expect(screen.getByRole('heading', { name: "That's all your approvals for today" })).toBeInTheDocument()
    out.unmount()

    const { user } = setup({ list: buildings.slice(0, 2) })
    await user.click(screen.getByRole('button', { name: /^Deny / }))
    await user.click(screen.getByRole('button', { name: /^Deny / }))
    expect(said()).toHaveTextContent(/^Denied .+\. You've seen every building for today\.$/)
  })

  it('the counter in the top bar is not a second live region saying the same thing', () => {
    setup()
    expect(document.querySelectorAll('[aria-live]')).toHaveLength(1)
  })
})

describe('a link to a building', () => {
  const linked = order[3]
  const profileOf = (b: Building) => screen.queryByRole('dialog', { name: `${b.name} profile` })

  it('?b=<id> opens that building\'s full profile over the deck', () => {
    setup({ address: fakeAddress(`${SITE}?b=${linked.id}`) })
    expect(profileOf(linked)).toBeInTheDocument()
    // The deck is underneath, untouched.
    expect(screen.getByText(whole(`${DAILY_APPROVALS} approvals left`))).toBeInTheDocument()
  })

  it('cleans the address when the profile closes', async () => {
    const address = fakeAddress(`${SITE}?b=${linked.id}`)
    const { user } = setup({ address })
    await user.click(screen.getByRole('button', { name: 'Close profile' }))
    expect(profileOf(linked)).not.toBeInTheDocument()
    expect(address.href()).toBe(SITE)
  })

  it('ignores a building it does not know, and takes it off the address', () => {
    const address = fakeAddress(`${SITE}?b=no-such-building`)
    setup({ address })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(address.href()).toBe(SITE)
  })

  it('ignores a retired building', () => {
    setup({ address: fakeAddress(`${SITE}?b=${linked.id}`), list: buildings.filter((b) => b.id !== linked.id) })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('the address follows whichever profile is open, so it can be copied', async () => {
    const address = fakeAddress()
    const { user } = setup({ address })
    await user.click(screen.getByRole('button', { name: 'Full profile' }))
    expect(address.href()).toBe(`${SITE}?b=${order[0].id}`)
    await user.click(screen.getByRole('button', { name: 'Close profile' }))
    expect(address.href()).toBe(SITE)
  })

  it('shows the building first to a first-time visitor, then how to play', async () => {
    const { user } = setup({ storage: memoryStorage(), address: fakeAddress(`${SITE}?b=${linked.id}`) })
    expect(profileOf(linked)).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'How to play' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close profile' }))
    expect(screen.getByRole('dialog', { name: 'How to play' })).toBeInTheDocument()
  })

  it("shares the building's own page where the site has them, and the game's address where it doesn't", async () => {
    const withPages = setup({ sharePages: true })
    await withPages.user.click(screen.getByRole('button', { name: 'Full profile' }))
    await withPages.user.click(screen.getByRole('button', { name: 'Share this building' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Link copied')
    expect(await navigator.clipboard.readText()).toBe(`${SITE}b/${order[0].id}`)
    withPages.unmount()

    const without = setup()
    await without.user.click(screen.getByRole('button', { name: 'Full profile' }))
    await without.user.click(screen.getByRole('button', { name: 'Share this building' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Link copied')
    expect(await navigator.clipboard.readText()).toBe(`${SITE}?b=${order[0].id}`)
  })

  it("the You page passes on the game's own address, whatever building the address bar is on", async () => {
    const { user } = setup({ address: fakeAddress(`${SITE}?b=${linked.id}`) })
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'You' }))
    const row = (await screen.findByText('Share Curb Appeal')).closest('.setting-row') as HTMLElement
    expect(within(row).getByRole('status')).toHaveTextContent('Send the game to a friend')
    await user.click(within(row).getByRole('button', { name: 'Share' }))
    expect(await within(row).findByText('Link copied')).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe(SITE)
  })

  it('the profile offers its link, and says what happened to it', async () => {
    const { ProfileSheet } = await import('./components/ProfileSheet')
    const user = userEvent.setup()
    const share = vi.fn().mockResolvedValue('copied')
    const link = `${SITE}?b=${linked.id}`
    render(<ProfileSheet building={linked} matched={false} link={link} share={share} onClose={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Share this building' }))
    expect(share).toHaveBeenCalledWith(linked, link)
    expect(screen.getByRole('status')).toHaveTextContent('Link copied')
  })
})

describe('sound', () => {
  it('plays the stamp for each decision, up for approve and down for deny', async () => {
    const { sound, played } = recorder()
    const { user } = setup({ sound })
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    await user.click(screen.getByRole('button', { name: `Deny ${order[1].name}` }))
    await user.keyboard('{ArrowRight}')
    expect(played).toEqual(['approve', 'deny', 'approve'])
  })

  it('plays its own sound for Undo, not the ordinary tick', async () => {
    const { sound, played } = recorder()
    const { user } = setup({ sound })
    await user.click(screen.getByRole('button', { name: `Deny ${order[0].name}` }))
    await user.click(screen.getByRole('button', { name: /^Undo denying/ }))
    expect(played).toEqual(['deny', 'undo'])
  })

  it('plays the same sound when Undo is pressed with the Z key', async () => {
    const { sound, played } = recorder()
    const { user } = setup({ sound })
    await user.keyboard('{ArrowLeft}')
    await user.keyboard('z')
    expect(played).toEqual(['deny', 'undo'])
  })

  it('follows the stamp with a fanfare when it is a match', async () => {
    const { sound, played } = recorder()
    const { user } = setup({ sound, rand: always })
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    expect(played).toEqual(['approve', 'match'])
    await user.click(screen.getByRole('button', { name: 'Keep swiping' }))
    expect(played).toEqual(['approve', 'match', 'tap'])
  })

  it('ticks for ordinary buttons, once each', async () => {
    const { sound, played } = recorder()
    const { user } = setup({ sound })
    await user.click(screen.getByRole('button', { name: /^Portfolio/ }))
    await user.click(screen.getByRole('button', { name: 'Swipe' }))
    await user.click(screen.getByRole('button', { name: 'Full profile' }))
    await user.click(screen.getByRole('button', { name: 'Close profile' }))
    expect(played).toEqual(['tap', 'tap', 'tap', 'tap'])
  })

  it('ticks once when an answer is picked by tapping its label', async () => {
    const { sound, played } = recorder()
    const { user } = setup({ sound })
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(screen.getByRole('button', { name: 'Make your profile' }))
    played.length = 0
    await user.click(screen.getByText('Right on the trolley line'))
    expect(played).toEqual(['tap'])
  })

  it('marks the end of the day when the last approval is used', async () => {
    const { sound, played } = recorder()
    const { user } = setup({ sound })
    for (let i = 0; i < DAILY_APPROVALS; i++) await user.click(screen.getByRole('button', { name: /^Approve / }))
    expect(played.slice(-2)).toEqual(['approve', 'dayOver'])
    expect(played.filter((name) => name === 'dayOver')).toHaveLength(1)
  })

  it('can be switched off on the You page, and stays off', async () => {
    const storage = seenIntro()
    const fake = fakeAudio()
    const { user } = setup({ storage, sound: createSoundPlayer({ kv: storage, audio: () => fake.ctx }) })
    await user.click(screen.getByRole('button', { name: 'You' }))
    const toggle = screen.getByRole('switch', { name: /Sound effects/ })
    expect(toggle).toBeChecked()
    const before = fake.oscillators.length
    expect(before).toBeGreaterThan(0) // the tap that opened this page

    await user.click(toggle)
    expect(toggle).not.toBeChecked()
    expect(storage.get(SOUND_KEY)).toBe('off')
    await user.click(screen.getByRole('button', { name: 'Curb Appeal, back to swiping' }))
    await user.click(screen.getByRole('button', { name: /^Approve / }))
    expect(fake.oscillators).toHaveLength(before)

    // back on: it answers with a tick so the player hears that it worked
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(screen.getByRole('switch', { name: /Sound effects/ }))
    expect(storage.get(SOUND_KEY)).toBeNull()
    expect(fake.oscillators.length).toBe(before + 1)
  })
})

describe('installing the game', () => {
  const lots = (n: number) => Array.from({ length: n }, (_, i) => ({ ...buildings[0], id: `b-${i}`, name: `Building ${i}` }))
  /** A browser that can install the game in the given way, and whose player answers the prompt. */
  function fakeInstaller(start: InstallWay, accepts = true) {
    let way = start
    const listeners = new Set<() => void>()
    const prompted = vi.fn()
    const installer: Installer = {
      way: () => way,
      prompt: async () => {
        prompted()
        way = accepts ? 'installed' : 'none'
        listeners.forEach((fn) => fn())
        return accepts
      },
      subscribe: (fn) => {
        listeners.add(fn)
        return () => void listeners.delete(fn)
      },
    }
    return { installer, prompted }
  }
  const outOfApprovals = async (user: ReturnType<typeof userEvent.setup>) => {
    for (let i = 0; i < DAILY_APPROVALS; i++) await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('heading', { name: "That's all your approvals for today" })).toBeInTheDocument()
  }

  it('is offered on the You page with a button, where the browser can install it', async () => {
    const { installer, prompted } = fakeInstaller('prompt')
    const played: string[] = []
    const sound: SoundPlayer = { play: (name) => void played.push(name), enabled: () => true, setEnabled: () => {}, unlock: () => {} }
    const { user } = setup({ installer, sound })
    await user.click(screen.getByRole('button', { name: 'You' }))
    expect(screen.getByText('One tap from your home screen, and it works offline.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Install' }))
    expect(prompted).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('Installed. Look for Curb Appeal on your home screen.')).toHaveAttribute('role', 'status')
    expect(screen.queryByRole('button', { name: 'Install' })).not.toBeInTheDocument()
    expect(played.at(-1)).toBe('success')
  })

  it('goes quiet when the player turns the prompt down', async () => {
    const { installer } = fakeInstaller('prompt', false)
    const { user } = setup({ installer })
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(screen.getByRole('button', { name: 'Install' }))
    expect(screen.queryByRole('button', { name: 'Install' })).not.toBeInTheDocument()
    expect(screen.queryByText(/^Installed\./)).not.toBeInTheDocument()
  })

  it('gives an iPhone the steps instead of a button', async () => {
    const { user } = setup({ installer: fakeInstaller('ios').installer })
    await user.click(screen.getByRole('button', { name: 'You' }))
    expect(screen.getByText(whole('In Safari, tap Share, then “Add to Home Screen”.'))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Install' })).not.toBeInTheDocument()
  })

  it('is not offered where the game cannot be installed, or already is', async () => {
    for (const way of ['none', 'installed'] as const) {
      const { user, unmount } = setup({ installer: fakeInstaller(way).installer, list: lots(DAILY_APPROVALS + 5) })
      await outOfApprovals(user)
      expect(screen.queryByRole('complementary', { name: 'Install Curb Appeal' })).not.toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'You' }))
      expect(screen.queryByText('Install Curb Appeal')).not.toBeInTheDocument()
      unmount()
    }
    // Nor when the app was given no installer at all.
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'You' }))
    expect(screen.queryByText('Install Curb Appeal')).not.toBeInTheDocument()
  })

  it('is suggested when the day is over, with a button that installs', async () => {
    const { installer, prompted } = fakeInstaller('prompt')
    const { user } = setup({ installer, list: lots(DAILY_APPROVALS + 5) })
    expect(screen.queryByRole('complementary', { name: 'Install Curb Appeal' })).not.toBeInTheDocument()
    await outOfApprovals(user)
    const tip = screen.getByRole('complementary', { name: 'Install Curb Appeal' })
    expect(tip).toHaveTextContent('Back tomorrow? Install Curb Appeal and it’s one tap from your home screen.')
    await user.click(within(tip).getByRole('button', { name: 'Install' }))
    expect(prompted).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('complementary', { name: 'Install Curb Appeal' })).not.toBeInTheDocument()
  })

  it('can be hidden from the end of the day for good, and stays on the You page', async () => {
    const storage = seenIntro()
    const { installer } = fakeInstaller('ios')
    const { user, unmount } = setup({ installer, storage, list: lots(DAILY_APPROVALS + 5) })
    await outOfApprovals(user)
    const tip = screen.getByRole('complementary', { name: 'Install Curb Appeal' })
    expect(tip).toHaveTextContent('Back tomorrow? Put Curb Appeal on your home screen. In Safari, tap Share, then “Add to Home Screen”.')
    await user.click(within(tip).getByRole('button', { name: 'Hide this tip' }))
    expect(screen.queryByRole('complementary', { name: 'Install Curb Appeal' })).not.toBeInTheDocument()
    expect(storage.get(INSTALL_TIP_KEY)).toBe('hidden')
    unmount()

    // Next time the game is opened, the day still over.
    const again = setup({ installer, storage, list: lots(DAILY_APPROVALS + 5) })
    expect(screen.getByRole('heading', { name: "That's all your approvals for today" })).toBeInTheDocument()
    expect(screen.queryByRole('complementary', { name: 'Install Curb Appeal' })).not.toBeInTheDocument()
    await again.user.click(screen.getByRole('button', { name: 'You' }))
    expect(screen.getByText('Install Curb Appeal')).toBeInTheDocument()
  })
})
