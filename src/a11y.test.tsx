// Automated accessibility checks (axe) for the main screens.
import { beforeAll, describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import raw from './data/buildings.json'
import type { Building } from './data/schema'
import App, { preloadPages } from './App'
import type { AccountUser, AuthService } from './auth/auth'
import { deck, newState } from './game/game'
import { PROFILE_KEY } from './game/profile'
import { INTRO_KEY, STORAGE_KEY, memoryStorage } from './game/storage'
import { axeProblems } from './test/axe'

// The Leaderboards and You pages load on demand; with their code in hand they render at once.
beforeAll(async () => {
  await preloadPages()
})

const buildings = raw as Building[]
const fixed = new Date('2026-12-12T09:00:00')
const now = () => fixed
const order = deck(newState(fixed), buildings, fixed)

const signedOut: AuthService = {
  onChange: (cb: (u: AccountUser | null) => void) => { queueMicrotask(() => cb(null)); return () => {} },
  signIn: async () => {},
  resetPassword: async () => {},
  signOut: async () => {},
  getToken: async () => null,
}

function setup(storage = memoryStorage({ [INTRO_KEY]: '1' }), rand = () => 0.999) {
  const user = userEvent.setup()
  render(<App buildings={buildings} storage={storage} rand={rand} now={now} auth={signedOut} />)
  return user
}

/** A device with three matches in different neighborhoods and a streak. */
function withMatches() {
  const state = {
    ...newState(fixed),
    matches: order.slice(0, 3).map((b, i) => ({ id: b.id, at: `2026-12-0${i + 1}T00:00:00Z` })),
    streak: { count: 4, lastDay: '2026-12-11' },
  }
  return memoryStorage({ [INTRO_KEY]: '1', [STORAGE_KEY]: JSON.stringify(state) })
}

describe('accessibility (axe)', () => {
  it('catches real problems (checks the checker)', async () => {
    render(<main><img src="x.png" /><button type="button"></button><input /></main>)
    const problems = await axeProblems()
    expect(problems.some((p) => p.startsWith('image-alt'))).toBe(true)
    expect(problems.some((p) => p.startsWith('button-name'))).toBe(true)
    expect(problems.some((p) => p.startsWith('label'))).toBe(true)
  })

  it('swipe deck', async () => {
    setup(withMatches())
    expect(await axeProblems()).toEqual([])
  })

  it('first-visit intro, every step', async () => {
    const user = setup(memoryStorage())
    for (let step = 0; step < 3; step++) {
      expect(await axeProblems()).toEqual([])
      if (step < 2) await user.click(screen.getByRole('button', { name: 'Next' }))
    }
  })

  it('full profile', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Full profile' }))
    expect(await axeProblems()).toEqual([])
  })

  it('match screen', async () => {
    const user = setup(undefined, () => 0)
    await user.click(screen.getByRole('button', { name: `Approve ${order[0].name}` }))
    screen.getByRole('dialog', { name: "It's a match" })
    expect(await axeProblems()).toEqual([])
  })

  it('portfolio with stats and filter', async () => {
    const user = setup(withMatches())
    await user.click(screen.getByRole('button', { name: 'Portfolio 3' }))
    await user.click(within(screen.getByRole('group', { name: 'Filter by neighborhood' })).getAllByRole('button')[1])
    expect(await axeProblems()).toEqual([])
  })

  it('empty portfolio', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Portfolio' }))
    expect(await axeProblems()).toEqual([])
  })

  it('sign-in sheet, including an error', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    await user.click(screen.getByRole('button', { name: 'Forgot password?' }))
    expect(await axeProblems()).toEqual([])
  })

  it('You page before a profile is made', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'You' }))
    expect(await axeProblems()).toEqual([])
  })

  it('profile editor', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(screen.getByRole('button', { name: 'Make your profile' }))
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    expect(await axeProblems()).toEqual([])
  })

  it('saved profile', async () => {
    const profile = {
      version: 1, name: 'Sam', avatar: 'dog',
      answers: [{ prompt: 'dealbreaker', answer: 'all-beige' }, { prompt: 'love-language', answer: 'retail' }, { prompt: 'perfect-sunday', answer: 'crane-watching' }],
      lookingFor: { types: ['residential'], heights: [], stages: ['proposed'], extras: [] },
    }
    const user = setup(memoryStorage({ [INTRO_KEY]: '1', [PROFILE_KEY]: JSON.stringify(profile) }))
    await user.click(screen.getByRole('button', { name: 'You' }))
    expect(await axeProblems()).toEqual([])
  })

  it('out of approvals', async () => {
    const ids = order.slice(0, 10).map((b) => b.id)
    const state = { ...newState(fixed), swipesToday: 10, seenToday: ids, approvedToday: ids }
    setup(memoryStorage({ [INTRO_KEY]: '1', [STORAGE_KEY]: JSON.stringify(state) }))
    screen.getByRole('heading', { name: "That's all your approvals for today" })
    expect(await axeProblems()).toEqual([])
  })

  it('seen today’s buildings', async () => {
    const ids = Array.from({ length: 40 }, (_, i) => `seen-${i}`)
    const state = { ...newState(fixed), swipesToday: 40, seenToday: ids, approvedToday: ids.slice(0, 4) }
    setup(memoryStorage({ [INTRO_KEY]: '1', [STORAGE_KEY]: JSON.stringify(state) }))
    screen.getByRole('heading', { name: "You've seen today's 40 buildings" })
    expect(await axeProblems()).toEqual([])
  })
})
