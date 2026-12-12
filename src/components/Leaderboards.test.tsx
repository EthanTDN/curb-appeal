import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import type { Leaderboard, LoadLeaderboard, Period, Which } from '../api/leaderboard'
import { axeProblems } from '../test/axe'
import { Leaderboards } from './Leaderboards'

const buildings = raw as Building[]
const [first, second, third] = buildings

function board(period: Period = 'week', which: Which = 'current', extra: Partial<Leaderboard> = {}): Leaderboard {
  const ranges: Record<string, [string | null, string]> = {
    'week:current': ['2026-12-07', '2026-12-13'],
    'week:previous': ['2026-11-30', '2026-12-06'],
    'month:current': ['2026-12-01', '2026-12-31'],
    'month:previous': ['2026-11-01', '2026-11-30'],
    'all:current': [null, '2026-12-12'],
  }
  const range = ranges[`${period}:${which}`]
  return {
    period,
    which,
    from: range[0],
    to: range[1],
    minSwipes: 20,
    buildings: [
      { building: first.id, approvals: 1412, score: 0.5 },
      { building: second.id, approvals: 388, score: 0.4 },
      { building: third.id, approvals: 1, score: 0.3 },
    ],
    neighborhoods: [{ neighborhood: 'North Park', approvals: 1201, score: 0.5 }],
    landUses: [{ landUse: 'mixed-use', approvals: 2300, score: 0.5 }, { landUse: 'park', approvals: 12, score: 0.2 }],
    ...extra,
  }
}

const linkTo = (b: Building) => `https://curb-appeal.test/?b=${b.id}`

function setup(load: LoadLeaderboard = vi.fn(async (p, w) => board(p, w)), mine?: ReadonlySet<string>) {
  const onOpen = vi.fn()
  const onBack = vi.fn()
  const share = vi.fn().mockResolvedValue('downloaded')
  const user = userEvent.setup()
  const utils = render(<Leaderboards load={load} buildings={buildings} mine={mine} onOpen={onOpen} onBack={onBack} linkTo={linkTo} share={share} />)
  return { user, load, onOpen, onBack, share, ...utils }
}

const rows = (heading: string) => {
  const list = screen.getByRole('heading', { name: heading }).parentElement!.querySelector('ol')!
  return within(list).getAllByRole('listitem').map((li) => li.textContent!.replace(/\s+/g, ' ').trim())
}

describe('Leaderboards', () => {
  it("shows this week's top buildings, neighborhoods and building types", async () => {
    const { load } = setup()
    expect(screen.getByRole('status')).toHaveTextContent('Counting approvals')
    expect(await screen.findByText('This week, Dec 7 – 13')).toBeInTheDocument()
    expect(load).toHaveBeenCalledWith('week', 'current')
    expect(rows('Buildings')).toEqual([
      `1${first.name}${first.neighborhood}1,412 approvals`,
      `2${second.name}${second.neighborhood}388 approvals`,
      `3${third.name}${third.neighborhood}1 approval`,
    ])
    expect(rows('Neighborhoods')).toEqual(['1North Park1,201 approvals'])
    expect(rows('Building types')).toEqual(['1Mixed-use2,300 approvals', '2Park12 approvals'])
    expect(screen.getByRole('button', { name: 'Week' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/once they have 20 swipes\s+and are approved at least as often as average/)).toBeInTheDocument()
  })

  it('never shows a denial', async () => {
    setup()
    await screen.findByRole('heading', { name: 'Buildings' })
    expect(document.body.textContent).not.toMatch(/den(y|ied|ial)/i)
  })

  it('opens a building when its row is tapped', async () => {
    const { user, onOpen } = setup()
    await user.click(await screen.findByRole('button', { name: new RegExp(second.name) }))
    expect(onOpen).toHaveBeenCalledWith(second)
  })

  it('switches between week, month and all time', async () => {
    const { user, load } = setup()
    await screen.findByText('This week, Dec 7 – 13')
    await user.click(screen.getByRole('button', { name: 'Month' }))
    expect(await screen.findByText('December 2026')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'All time' }))
    expect(await screen.findByText('All time', { selector: '.boards-range span' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^See last|^Back to/ })).not.toBeInTheDocument()
    expect(vi.mocked(load).mock.calls).toEqual([['week', 'current'], ['month', 'current'], ['all', 'current']])
  })

  it("shows last week's and last month's final results", async () => {
    const { user, load } = setup()
    await user.click(await screen.findByRole('button', { name: 'See last week' }))
    expect(await screen.findByText('Last week, Nov 30 – Dec 6')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back to this week' }))
    expect(await screen.findByText('This week, Dec 7 – 13')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Month' }))
    await user.click(await screen.findByRole('button', { name: 'See last month' }))
    expect(await screen.findByText('November 2026')).toBeInTheDocument()
    // Picking a period always starts on the one in progress.
    await user.click(screen.getByRole('button', { name: 'Week' }))
    expect(await screen.findByText('This week, Dec 7 – 13')).toBeInTheDocument()
    expect(vi.mocked(load).mock.calls).toEqual([['week', 'current'], ['week', 'previous'], ['month', 'current'], ['month', 'previous']])
  })

  it("doesn't fetch a board again in the same visit", async () => {
    const { user, load } = setup()
    await screen.findByText('This week, Dec 7 – 13')
    await user.click(screen.getByRole('button', { name: 'Month' }))
    await screen.findByText('December 2026')
    await user.click(screen.getByRole('button', { name: 'Week' }))
    expect(screen.getByText('This week, Dec 7 – 13')).toBeInTheDocument()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('offers a retry when the leaderboards fail to load', async () => {
    let fail = true
    const load = vi.fn(async (p: Period, w: Which) => {
      if (fail) throw new Error('offline')
      return board(p, w)
    })
    const { user } = setup(load)
    expect(await screen.findByRole('heading', { name: "Couldn't load the leaderboards" })).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('This week, Dec 7 – 13')).toBeInTheDocument()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('tries a failed board again when you come back to it', async () => {
    let fail = true
    const load = vi.fn(async (p: Period, w: Which) => {
      if (fail && p === 'week') throw new Error('offline')
      return board(p, w)
    })
    const { user } = setup(load)
    await screen.findByRole('heading', { name: "Couldn't load the leaderboards" })
    await user.click(screen.getByRole('button', { name: 'Month' }))
    await screen.findByText('December 2026')
    fail = false
    await user.click(screen.getByRole('button', { name: 'Week' }))
    expect(await screen.findByText('This week, Dec 7 – 13')).toBeInTheDocument()
  })

  it('explains an empty board and offers a way back to swiping', async () => {
    const { user, onBack } = setup(async (p, w) => board(p, w, { buildings: [], neighborhoods: [], landUses: [] }))
    expect(await screen.findByRole('heading', { name: 'Not enough swipes yet' })).toBeInTheDocument()
    expect(screen.getByText(/once it has 20 swipes this week/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Start swiping' }))
    expect(onBack).toHaveBeenCalled()
  })

  it('says so when neighborhoods qualify but no single building does', async () => {
    setup(async (p, w) => board(p, w, { buildings: [] }))
    expect(await screen.findByText('No building has 20 swipes yet.')).toBeInTheDocument()
    expect(rows('Neighborhoods')).toHaveLength(1)
  })

  it("skips a building this copy of the app doesn't know, keeping the others' ranks", async () => {
    setup(async (p, w) => board(p, w, { buildings: [{ building: 'added-since', approvals: 900, score: 0.9 }, { building: first.id, approvals: 30, score: 0.5 }] }))
    await screen.findByRole('heading', { name: 'Buildings' })
    expect(rows('Buildings')).toEqual([`2${first.name}${first.neighborhood}30 approvals`])
  })

  it("shares the board's number one, with its title and a link to the building", async () => {
    const { user, share } = setup()
    await user.click(await screen.findByRole('button', { name: 'Share the top building' }))
    expect(share).toHaveBeenCalledWith(first, "This week's most approved", expect.any(Function), linkTo(first))
    expect(screen.getByRole('status')).toHaveTextContent('Image saved')

    // Each board titles its own number one, and the last result doesn't linger.
    await user.click(screen.getByRole('button', { name: 'Month' }))
    await user.click(await screen.findByRole('button', { name: 'See last month' }))
    await screen.findByText('November 2026')
    expect(screen.getByRole('status')).toHaveTextContent('')
    await user.click(screen.getByRole('button', { name: 'Share the top building' }))
    expect(share).toHaveBeenLastCalledWith(first, "Last month's most approved", expect.any(Function), linkTo(first))
  })

  it("gives number one its picture, and nobody else's", async () => {
    setup()
    await screen.findByRole('heading', { name: 'Buildings' })
    const list = screen.getByRole('heading', { name: 'Buildings' }).parentElement!.querySelector('ol')!
    expect(list.querySelectorAll('svg')).toHaveLength(1)
    expect(within(list).getAllByRole('listitem')[0].querySelector('svg')).not.toBeNull()
  })

  it('offers nothing to share when no building qualifies, or the top one is unknown here', async () => {
    const none = setup(async (p, w) => board(p, w, { buildings: [] }))
    await screen.findByText('No building has 20 swipes yet.')
    expect(screen.queryByRole('button', { name: 'Share the top building' })).not.toBeInTheDocument()
    none.unmount()

    // The real number one was added since this copy of the app was built: the runner-up must
    // not be passed off as the top building.
    setup(async (p, w) => board(p, w, { buildings: [{ building: 'added-since', approvals: 900, score: 0.9 }, { building: first.id, approvals: 30, score: 0.5 }] }))
    await screen.findByRole('heading', { name: 'Buildings' })
    expect(screen.queryByRole('button', { name: 'Share the top building' })).not.toBeInTheDocument()
    expect(document.querySelector('.board svg')).toBeNull()
  })

  it("marks the buildings in the player's portfolio, in words", async () => {
    setup(undefined, new Set([second.id]))
    await screen.findByRole('heading', { name: 'Buildings' })
    const row = (b: Building) => screen.getByRole('button', { name: new RegExp(`^\\d+\\s*${b.name}`) })
    expect(row(second)).toHaveTextContent('In your portfolio')
    expect(row(first)).not.toHaveTextContent('In your portfolio')
    expect(row(third)).not.toHaveTextContent('In your portfolio')
    // Neighborhoods and building types are never marked: a portfolio holds buildings.
    expect(screen.getAllByText('In your portfolio')).toHaveLength(1)
  })

  it('marks nothing for a player with no matches', async () => {
    setup(undefined, new Set())
    await screen.findByRole('heading', { name: 'Buildings' })
    expect(screen.queryByText('In your portfolio')).not.toBeInTheDocument()
  })

  it('has no accessibility problems, loaded or failed', async () => {
    const loaded = setup(undefined, new Set([first.id, second.id]))
    await screen.findByRole('heading', { name: 'Buildings' })
    expect(await axeProblems(loaded.container)).toEqual([])
    loaded.unmount()
    const failed = setup(async () => { throw new Error('offline') })
    await screen.findByRole('heading', { name: "Couldn't load the leaderboards" })
    expect(await axeProblems(failed.container)).toEqual([])
  })
})
