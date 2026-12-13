import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App, { preloadPages } from '../App'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import { ProfilePage } from './ProfilePage'
import { PROFILE_KEY, loadProfile, type PlayerProfile } from '../game/profile'
import { PROFILE_PROMPTS, findAnswer } from '../data/profilePrompts'
import { feelingAbout } from '../game/chemistry'
import { deck, newState } from '../game/game'
import { INTRO_KEY, memoryStorage, type KeyValue } from '../game/storage'

// The Leaderboards and You pages load on demand; with their code in hand they render at once.
beforeAll(async () => {
  await preloadPages()
})

const buildings = raw as Building[]

const now = () => new Date('2026-12-12T09:00:00')

function setup(storage: KeyValue = memoryStorage({ [INTRO_KEY]: '1' })) {
  const user = userEvent.setup()
  const utils = render(<App buildings={buildings} storage={storage} now={now} rand={() => 0.999} auth={null} />)
  return { user, storage, ...utils }
}

const saved: PlayerProfile = {
  version: 1,
  name: 'Swipe Fan',
  avatar: 'trolley',
  answers: [
    { prompt: 'ideal-neighborhood', answer: 'trolley-line' },
    { prompt: 'dealbreaker', answer: 'blank-walls' },
    { prompt: 'love-language', answer: 'bike-lanes' },
  ],
  lookingFor: { types: ['mixed-use'], heights: ['mid'], stages: [], extras: ['affordable-homes'] },
}
const withProfile = () => memoryStorage({ [INTRO_KEY]: '1', [PROFILE_KEY]: JSON.stringify(saved) })
const slot = (n: number) => screen.getByRole('group', { name: `Prompt ${n} of 3` })

describe('profile page', () => {
  it('makes a profile from the You page and keeps it after a reload', async () => {
    const { user, storage, unmount } = setup()
    await user.click(screen.getByRole('button', { name: 'You' }))
    expect(screen.getByRole('heading', { name: 'You' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Make your profile' }))
    expect(screen.getByRole('heading', { name: 'Make your dating profile' })).toBeInTheDocument()

    await user.type(screen.getByLabelText(/Name/), 'Swipe Fan')
    await user.click(screen.getByRole('radio', { name: 'Trolley' }))
    await user.click(within(slot(1)).getByRole('radio', { name: 'Right on the trolley line' }))
    await user.click(within(slot(2)).getByRole('radio', { name: 'A blank wall facing the street' }))
    await user.click(within(slot(3)).getByRole('radio', { name: 'Protected bike lanes' }))
    await user.click(screen.getByRole('checkbox', { name: 'Mixed-use' }))
    await user.click(screen.getByRole('checkbox', { name: 'Mid-rise (5–11)' }))
    await user.click(screen.getByRole('checkbox', { name: 'Includes affordable homes' }))
    await user.click(screen.getByRole('button', { name: 'Save profile' }))

    expect(screen.getByRole('heading', { name: 'Swipe Fan' })).toBeInTheDocument()
    expect(screen.getByText('Right on the trolley line')).toBeInTheDocument()
    const tags = within(screen.getByRole('list')).getAllByRole('listitem').map((li) => li.textContent)
    expect(tags).toEqual(['Mixed-use', 'Mid-rise', 'Affordable homes'])
    // Saved with the time of the edit, so a signed-in player's newer edit can win across devices.
    expect(loadProfile(storage)).toEqual({ ...saved, updatedAt: now().toISOString() })
    // the settings come back under the saved profile
    expect(screen.getByRole('switch', { name: /Sound effects/ })).toBeInTheDocument()

    unmount()
    setup(storage)
    await userEvent.setup().click(screen.getByRole('button', { name: 'You' }))
    expect(screen.getByRole('heading', { name: 'Swipe Fan' })).toBeInTheDocument()
  })

  it('asks for all three answers before saving', async () => {
    const { user, storage } = setup()
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(screen.getByRole('button', { name: 'Make your profile' }))
    // the editor has the page to itself
    expect(screen.queryByRole('switch', { name: /Sound effects/ })).not.toBeInTheDocument()
    await user.click(within(slot(1)).getByRole('radio', { name: 'Right on the trolley line' }))
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Pick an answer for each of your three prompts.')
    expect(within(slot(2)).getAllByRole('radio')[0]).toHaveFocus()
    expect(loadProfile(storage)).toBeNull()
  })

  it('never offers the same prompt twice, and a new prompt clears the old answer', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(screen.getByRole('button', { name: 'Make your profile' }))
    const question1 = within(slot(1)).getByRole('combobox', { name: 'Prompt 1 question' })
    const options1 = within(question1).getAllByRole('option').map((o) => o.textContent)
    expect(options1).not.toContain('Dealbreaker…')
    expect(options1).toContain('My perfect Sunday…')

    await user.click(within(slot(1)).getByRole('radio', { name: 'Right on the trolley line' }))
    await user.selectOptions(question1, 'My perfect Sunday…')
    expect(within(slot(1)).getByRole('radio', { name: 'Beach, burrito, nap' })).not.toBeChecked()
    expect(within(slot(1)).queryByRole('radio', { name: 'Right on the trolley line' })).not.toBeInTheDocument()
    expect(within(slot(2)).getByRole('combobox')).not.toHaveTextContent('My perfect Sunday…')
  })

  it('a name is optional', async () => {
    const { user, storage } = setup()
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(screen.getByRole('button', { name: 'Make your profile' }))
    for (const n of [1, 2, 3]) await user.click(within(slot(n)).getAllByRole('radio')[0])
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    expect(screen.getByRole('heading', { name: 'Anonymous admirer' })).toBeInTheDocument()
    expect(screen.getByText('Open to anything. Every building has a chance.')).toBeInTheDocument()
    expect(loadProfile(storage)?.name).toBe('')
  })

  it('edits an existing profile, with cancel', async () => {
    const { user, storage } = setup(withProfile())
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(screen.getByRole('button', { name: 'Edit profile' }))
    expect(screen.getByLabelText(/Name/)).toHaveValue('Swipe Fan')
    expect(screen.getByRole('radio', { name: 'Trolley' })).toBeChecked()
    await user.clear(screen.getByLabelText(/Name/))
    await user.type(screen.getByLabelText(/Name/), 'Changed my mind')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('heading', { name: 'Swipe Fan' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Edit profile' }))
    await user.click(screen.getByRole('radio', { name: 'Taco' }))
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    expect(loadProfile(storage)?.avatar).toBe('taco')
  })

  it('deletes the profile after a second tap', async () => {
    const { user, storage } = setup(withProfile())
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(screen.getByRole('button', { name: 'Delete profile' }))
    expect(loadProfile(storage)).not.toBeNull()
    await user.click(screen.getByRole('button', { name: 'Tap again to delete your profile' }))
    expect(loadProfile(storage)).toBeNull()
    expect(screen.getByRole('heading', { name: 'You' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Make your profile' })).toBeInTheDocument()
  })

  it('the portfolio invites players without a profile to make one', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Portfolio' }))
    await user.click(screen.getByRole('button', { name: 'Make profile' }))
    expect(screen.getByRole('heading', { name: 'Make your dating profile' })).toBeInTheDocument()
    // cancelling lands on the You page, and coming back later doesn't reopen the editor
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('heading', { name: 'You' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Swipe' }))
    await user.click(screen.getByRole('button', { name: 'You' }))
    expect(screen.getByRole('heading', { name: 'You' })).toBeInTheDocument()
  })

  it('no invite once there is a profile', async () => {
    const { user } = setup(withProfile())
    await user.click(screen.getByRole('button', { name: 'Portfolio' }))
    expect(screen.queryByRole('button', { name: 'Make profile' })).not.toBeInTheDocument()
  })
})

describe('your type', () => {
  it('says so on the full profile of a building that fits, and not otherwise', async () => {
    const fits = memoryStorage({ [INTRO_KEY]: '1', [PROFILE_KEY]: JSON.stringify({ ...saved, lookingFor: { types: ['residential', 'mixed-use', 'commercial', 'civic', 'park'], heights: [], stages: [], extras: [] } }) })
    const { user, unmount } = setup(fits)
    await user.click(screen.getByRole('button', { name: 'Full profile' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('You’re their type')
    unmount()

    const noFit = memoryStorage({ [INTRO_KEY]: '1', [PROFILE_KEY]: JSON.stringify({ ...saved, lookingFor: { types: [], heights: [], stages: [], extras: [] } }) })
    const second = setup(noFit)
    await second.user.click(screen.getByRole('button', { name: 'Full profile' }))
    expect(screen.getByRole('dialog')).not.toHaveTextContent('their type')
  })

  it('the full profile says which of your answers the building loves, and what that does to your chances', async () => {
    const top = deck(newState(now()), buildings, now())[0]
    // One answer the day's first building loves, and the first answers of two other prompts.
    const lovedPrompt = PROFILE_PROMPTS.find((p) => p.answers.some((a) => feelingAbout(top, a.id) === 'love'))!
    const loved = lovedPrompt.answers.find((a) => feelingAbout(top, a.id) === 'love')!
    const others = PROFILE_PROMPTS.filter((p) => p !== lovedPrompt).slice(0, 2).map((p) => ({ prompt: p.id, answer: p.answers[0].id }))
    const answers = [{ prompt: lovedPrompt.id, answer: loved.id }, ...others]
    const allTypes = { types: ['residential', 'mixed-use', 'commercial', 'civic', 'park'], heights: [], stages: [], extras: [] }
    const { user } = setup(memoryStorage({ [INTRO_KEY]: '1', [PROFILE_KEY]: JSON.stringify({ ...saved, answers, lookingFor: allTypes }) }))
    await user.click(screen.getByRole('button', { name: 'Full profile' }))
    const dialog = screen.getByRole('dialog', { name: `${top.name} profile` })
    expect(within(dialog).getByText('You’re their type.')).toBeInTheDocument()
    expect(within(dialog).getAllByRole('listitem')[0]).toHaveTextContent(`Loves your answer about ${findAnswer(lovedPrompt.id, loved.id)!.topic}`)
    // Their type, and an answer it loves: more likely, whatever the other two answers do.
    expect(dialog).toHaveTextContent('Your profile makes them more likely to approve you back.')
  })

  it('the full profile says nothing about you without a profile of your own', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Full profile' }))
    expect(screen.getByRole('dialog')).not.toHaveTextContent(/their type|your answer|Your profile/)
  })
})

describe('match reactions', () => {
  it('the building says something about your profile when you match', async () => {
    const user = userEvent.setup()
    render(<App buildings={buildings} storage={withProfile()} now={now} rand={() => 0} auth={null} />)
    const name = screen.getByRole('article').querySelector('h2')!.textContent!
    await user.click(screen.getByRole('button', { name: `Approve ${name}` }))
    const reaction = screen.getByRole('dialog', { name: "It's a match" }).querySelector('.match-reaction')
    expect(reaction?.textContent).toMatch(new RegExp(`^“${name} .+”$`))
  })

  it('no reaction without a profile', async () => {
    const user = userEvent.setup()
    render(<App buildings={buildings} storage={memoryStorage({ [INTRO_KEY]: '1' })} now={now} rand={() => 0} auth={null} />)
    await user.click(screen.getAllByRole('button', { name: /^Approve / })[0])
    expect(screen.getByRole('dialog', { name: "It's a match" }).querySelector('.match-reaction')).toBeNull()
  })
})

describe('sharing your profile', () => {
  it('makes a profile image and reports how it went', async () => {
    const user = userEvent.setup()
    const share = vi.fn().mockResolvedValue('downloaded')
    render(<ProfilePage profile={saved} onSave={() => {}} onDelete={() => {}} share={share} />)
    await user.click(screen.getByRole('button', { name: 'Share' }))
    expect(share).toHaveBeenCalledWith(expect.any(Function))
    expect(screen.getByRole('status')).toHaveTextContent('Image saved')
  })
})
