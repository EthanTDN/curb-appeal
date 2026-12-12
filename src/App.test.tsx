import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import raw from './data/buildings.json'
import type { Building } from './data/schema'
import App from './App'
import { DAILY_SWIPES, deck, newState } from './game/game'
import { INTRO_KEY, STORAGE_KEY, memoryStorage, type KeyValue } from './game/storage'

const buildings = raw as Building[]
const fixed = new Date('2026-12-12T09:00:00')
const now = () => fixed
const order = deck(newState(fixed), buildings, fixed)
const never = () => 0.999
const always = () => 0
/** A device that has already seen the intro. */
const seenIntro = () => memoryStorage({ [INTRO_KEY]: '1' })

function setup(opts: { rand?: () => number; storage?: KeyValue; list?: Building[] } = {}) {
  const storage = opts.storage ?? seenIntro()
  const user = userEvent.setup()
  const utils = render(<App buildings={opts.list ?? buildings} storage={storage} rand={opts.rand ?? never} now={now} />)
  return { user, storage, ...utils }
}

const topCardName = () => within(screen.getByRole('article', { name: order[0].name })).getByRole('heading')

describe('swiping', () => {
  it('shows the first building of the day', () => {
    setup()
    expect(topCardName()).toHaveTextContent(order[0].name)
    expect(screen.getByText(`${DAILY_SWIPES} swipes left`)).toBeInTheDocument()
  })

  it('approve and deny buttons advance the stack and save each decision', async () => {
    const { user, storage } = setup()
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    await user.click(screen.getByRole('button', { name: `Deny ${order[1].name}` }))
    expect(screen.getByRole('button', { name: `Approve ${order[2].name}` })).toBeInTheDocument()
    const saved = JSON.parse(storage.get(STORAGE_KEY)!)
    expect(saved.seenToday).toEqual([order[0].id, order[1].id])
    expect(saved.totals).toEqual({ approved: 1, denied: 1 })
    expect(screen.getByText(`${DAILY_SWIPES - 2} swipes left`)).toBeInTheDocument()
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
    await user.click(screen.getByRole('button', { name: 'Portfolio 0' }))
    expect(screen.getByText('No matches yet')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Start swiping' }))
    expect(topCardName()).toBeInTheDocument()
  })
})

describe('limits', () => {
  it('shows a countdown when out of swipes', async () => {
    const list = Array.from({ length: DAILY_SWIPES + 2 }, (_, i) => ({ ...buildings[0], id: `b-${i}`, name: `Building ${i}` }))
    const { user } = setup({ list })
    for (let i = 0; i < DAILY_SWIPES; i++) await user.keyboard('{ArrowLeft}')
    expect(screen.getByText("That's all your swipes for today")).toBeInTheDocument()
    expect(screen.getByText('15h 0m')).toBeInTheDocument()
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
})

describe('reset', () => {
  it('asks for a second tap before removing matches', async () => {
    const { user } = setup({ rand: always })
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    await user.click(screen.getByRole('button', { name: 'See portfolio' }))
    await user.click(screen.getByRole('button', { name: 'Reset progress' }))
    expect(screen.getByRole('button', { name: new RegExp(order[0].name) })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tap again to remove all matches' }))
    expect(screen.getByText(`${DAILY_SWIPES} swipes left`)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Portfolio 0' })).toBeInTheDocument()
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
    expect(intro).toHaveTextContent(`${DAILY_SWIPES} swipes a day`)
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
    expect(screen.getByText(`${DAILY_SWIPES} swipes left`)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(storage.get(INTRO_KEY)).toBe('1')
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByText(`${DAILY_SWIPES - 1} swipes left`)).toBeInTheDocument()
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
    expect(screen.queryByText(/day streak/)).not.toBeInTheDocument()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByText(/1-day streak/)).toBeInTheDocument()
  })

  it('grows when swiping the day after, with a reminder until then', async () => {
    const { user } = setup({ storage: saved({ count: 2, lastDay: '2026-12-11' }) })
    expect(screen.getByText(/2-day streak/)).toHaveTextContent('swipe today to keep it')
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByText(/3-day streak/)).not.toHaveTextContent('keep it')
  })

  it('is gone after a skipped day', () => {
    setup({ storage: saved({ count: 5, lastDay: '2026-12-10' }) })
    expect(screen.queryByText(/day streak/)).not.toBeInTheDocument()
  })
})

describe('share', () => {
  it('shows the outcome after sharing a match', async () => {
    const { MatchScreen } = await import('./components/MatchScreen')
    const user = userEvent.setup()
    const share = vi.fn().mockResolvedValue('downloaded')
    render(<MatchScreen building={order[0]} onKeepSwiping={() => {}} onPortfolio={() => {}} share={share} />)
    await user.click(screen.getByRole('button', { name: 'Share' }))
    expect(share).toHaveBeenCalledWith(order[0], expect.any(Function))
    expect(screen.getByRole('status')).toHaveTextContent('Image saved')
  })
})
