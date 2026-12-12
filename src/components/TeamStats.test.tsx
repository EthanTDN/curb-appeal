import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App, { preloadPages } from '../App'
import type { Period, Which } from '../api/leaderboard'
import type { LoadTeamStats, TeamStats as Stats } from '../api/team'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import { SIGNED_IN_HINT } from '../auth/auth'
import { INTRO_KEY, memoryStorage } from '../game/storage'
import { fakeAuth } from '../test/fakeAuth'
import { axeProblems } from '../test/axe'
import { DAYS_SHOWN, TeamStats } from './TeamStats'

// The Leaderboards and You pages load on demand; with their code in hand they render at once.
beforeAll(async () => {
  await preloadPages()
})

const buildings = raw as Building[]
const [first, second, third] = buildings

const RANGES: Record<string, [string | null, string]> = {
  'week:current': ['2026-12-07', '2026-12-13'],
  'week:previous': ['2026-11-30', '2026-12-06'],
  'month:current': ['2026-12-01', '2026-12-31'],
  'month:previous': ['2026-11-01', '2026-11-30'],
  'all:current': [null, '2026-12-12'],
}

function stats(period: Period = 'week', which: Which = 'current', extra: Partial<Stats> = {}): Stats {
  const [from, to] = RANGES[`${period}:${which}`]
  return {
    period,
    which,
    from,
    to,
    buildings: [
      { building: first.id, approvals: 1, denials: 70, matches: 0 },
      { building: second.id, approvals: 30, denials: 30, matches: 12 },
      { building: third.id, approvals: 9, denials: 1, matches: 1 },
      { building: 'retired-tower', approvals: 2, denials: 3, matches: 1 },
    ],
    days: [
      { day: '2026-12-11', approvals: 20, denials: 60, matches: 8 },
      { day: '2026-12-12', approvals: 22, denials: 44, matches: 6 },
    ],
    ...extra,
  }
}

const loader = (reply: (p: Period, w: Which) => Stats | null = stats) => vi.fn<LoadTeamStats>(async (p, w) => reply(p, w))
const show = (load: LoadTeamStats, onBack = () => {}) => render(<TeamStats load={load} buildings={buildings} onBack={onBack} />)
const buildingRows = () => within(screen.getAllByRole('table')[0]).getAllByRole('row').slice(1)
const names = () => buildingRows().map((r) => within(r).getByRole('rowheader').firstElementChild!.textContent)

describe('TeamStats', () => {
  it('shows totals and every building with approvals, denials, rate and matches', async () => {
    show(loader())
    expect(await screen.findByText('This week, Dec 7 – 13')).toBeInTheDocument()
    expect(screen.getByText('Swipes').nextElementSibling).toHaveTextContent('146')
    expect(screen.getByText('Approved', { selector: 'dt' }).nextElementSibling).toHaveTextContent('42 29%')
    expect(screen.getByText('Matches', { selector: 'dt' }).nextElementSibling).toHaveTextContent('14')

    const rows = buildingRows()
    expect(rows).toHaveLength(4)
    expect(within(rows[0]).getByRole('rowheader')).toHaveTextContent(`${first.name}${first.neighborhood} · 0 matches`)
    expect(within(rows[0]).getAllByRole('cell').map((c) => c.textContent)).toEqual(['1', '70', '1%'])
    expect(within(rows[2]).getByRole('rowheader')).toHaveTextContent('1 match')
    // A building this copy of the app doesn't have (retired, or newer than this build) still counts.
    expect(within(rows[3]).getByRole('rowheader')).toHaveTextContent('retired-towerNo longer in the game · 1 match')
  })

  it('sorts by what the team asks for', async () => {
    const user = userEvent.setup()
    show(loader())
    await screen.findByText('This week, Dec 7 – 13')
    expect(names()).toEqual([first.name, second.name, third.name, 'retired-tower'])
    await user.click(screen.getByRole('button', { name: 'Most approved' }))
    expect(names()).toEqual([second.name, third.name, 'retired-tower', first.name])
    await user.click(screen.getByRole('button', { name: 'Best rate' }))
    expect(names()).toEqual([third.name, second.name, 'retired-tower', first.name])
    await user.click(screen.getByRole('button', { name: 'Most denied' }))
    expect(names()[0]).toBe(first.name)
    expect(screen.getByRole('button', { name: 'Most denied' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('lists days newest first', async () => {
    show(loader())
    await screen.findByText('This week, Dec 7 – 13')
    const days = within(screen.getAllByRole('table')[1]).getAllByRole('row').slice(1)
    expect(days.map((r) => r.textContent)).toEqual(['Sat, Dec 1222446', 'Fri, Dec 1120608'])
  })

  it(`shows ${DAYS_SHOWN} days until asked for all of them`, async () => {
    const user = userEvent.setup()
    const days = Array.from({ length: 30 }, (_, i) => ({ day: `2026-11-${String(i + 1).padStart(2, '0')}`, approvals: i, denials: 1, matches: 0 }))
    show(loader((p, w) => stats(p, w, { days })))
    await user.click(await screen.findByRole('button', { name: 'All time' }))
    const table = () => within(screen.getAllByRole('table')[1]).getAllByRole('row').slice(1)
    await screen.findByText('The by-day table covers the last 90 days.')
    expect(table()).toHaveLength(DAYS_SHOWN)
    expect(table()[0]).toHaveTextContent('Mon, Nov 30')
    await user.click(screen.getByRole('button', { name: 'Show all 30 days' }))
    expect(table()).toHaveLength(30)
    expect(screen.queryByRole('button', { name: /^Show all/ })).not.toBeInTheDocument()
  })

  it('switches period and looks back one, fetching each once', async () => {
    const user = userEvent.setup()
    const load = loader()
    show(load)
    await screen.findByText('This week, Dec 7 – 13')
    await user.click(screen.getByRole('button', { name: 'See last week' }))
    expect(await screen.findByText('Last week, Nov 30 – Dec 6')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Month' }))
    expect(await screen.findByText('December 2026')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Week' }))
    await screen.findByText('This week, Dec 7 – 13')
    expect(load.mock.calls).toEqual([['week', 'current'], ['week', 'previous'], ['month', 'current']])
    await user.click(screen.getByRole('button', { name: 'All time' }))
    expect(await screen.findByText('All time', { selector: '.boards-range span' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^See last/ })).not.toBeInTheDocument()
  })

  it('says so when nobody has swiped in the period', async () => {
    show(loader((p, w) => stats(p, w, { buildings: [], days: [] })))
    expect(await screen.findByRole('heading', { name: 'No swipes yet this week' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('offers to try again after a failure', async () => {
    const user = userEvent.setup()
    const load = vi.fn<LoadTeamStats>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(stats())
    show(load)
    expect(await screen.findByRole('heading', { name: "Couldn't load the team stats" })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('This week, Dec 7 – 13')).toBeInTheDocument()
  })

  it('turns away an account that has lost access', async () => {
    const user = userEvent.setup()
    const onBack = vi.fn()
    show(loader(() => null), onBack)
    expect(await screen.findByRole('heading', { name: 'This page is for the BuildSD team' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back to your page' }))
    expect(onBack).toHaveBeenCalled()
  })

  it('has no accessibility problems', async () => {
    const { container } = show(loader())
    await screen.findByText('This week, Dec 7 – 13')
    expect(await axeProblems(container)).toEqual([])
  })
})

describe('the way in to the team stats', () => {
  const now = () => new Date('2026-12-12T09:00:00')
  const member = { uid: 'u-team', email: 'editor@buildsd.org', displayName: null }
  const signedIn = () => memoryStorage({ [INTRO_KEY]: '1', [SIGNED_IN_HINT]: '1' })
  const app = (load: LoadTeamStats | null, auth = fakeAuth(member), storage = signedIn()) =>
    render(<App buildings={buildings} storage={storage} auth={auth} now={now} teamStats={load} />)

  it('is on the You page for a team account, and only asked for once that page opens', async () => {
    const user = userEvent.setup()
    const load = loader()
    app(load)
    await Promise.resolve()
    expect(load).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(await screen.findByRole('button', { name: 'Team stats' }))
    expect(await screen.findByRole('heading', { name: 'Team stats' })).toBeInTheDocument()
    expect(await screen.findByText('This week, Dec 7 – 13')).toBeInTheDocument()
  })

  it("isn't there for any other account", async () => {
    const user = userEvent.setup()
    const load = loader(() => null)
    app(load)
    await user.click(screen.getByRole('button', { name: 'You' }))
    await screen.findByText(/^Signed in as/)
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('button', { name: 'Team stats' })).not.toBeInTheDocument()
    // Leaving and coming back doesn't ask again.
    await user.click(screen.getByRole('button', { name: 'Swipe' }))
    await user.click(screen.getByRole('button', { name: 'You' }))
    expect(load).toHaveBeenCalledTimes(1)
  })

  it("isn't there when the check fails or nobody is signed in", async () => {
    const user = userEvent.setup()
    const failing = vi.fn<LoadTeamStats>().mockRejectedValue(new Error('offline'))
    const { unmount } = app(failing)
    await user.click(screen.getByRole('button', { name: 'You' }))
    await vi.waitFor(() => expect(failing).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: 'Team stats' })).not.toBeInTheDocument()
    unmount()

    const load = loader()
    app(load, fakeAuth(null), memoryStorage({ [INTRO_KEY]: '1' }))
    await user.click(screen.getByRole('button', { name: 'You' }))
    expect(load).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Team stats' })).not.toBeInTheDocument()
  })

  it('closes when the account signs out', async () => {
    const user = userEvent.setup()
    const auth = fakeAuth(member)
    app(loader(), auth)
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(await screen.findByRole('button', { name: 'Team stats' }))
    await screen.findByText('This week, Dec 7 – 13')
    await auth.signOut()
    expect(await screen.findByRole('heading', { name: 'You' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Team stats' })).not.toBeInTheDocument()
  })
})
