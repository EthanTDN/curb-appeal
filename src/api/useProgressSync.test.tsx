import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App, { preloadPages } from '../App'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import { SIGNED_IN_HINT } from '../auth/auth'
import type { GameState } from '../game/game'
import { PROFILE_KEY, loadProfile, type PlayerProfile, type ProfileRecord } from '../game/profile'
import { INTRO_KEY, STORAGE_KEY, memoryStorage } from '../game/storage'
import { fakeAuth } from '../test/fakeAuth'
import type { ProgressSync, SyncOutcome } from './sync'
import { REFRESH_AFTER_MS, RETRY_AFTER_MS, SAVE_AFTER_MS } from './useProgressSync'

// The Leaderboards and You pages load on demand; with their code in hand they render at once.
beforeAll(async () => {
  await preloadPages()
})

const buildings = raw as Building[]
const [first, second, third] = buildings
const now = () => new Date(2026, 11, 12, 9)
const TODAY = '2026-12-12'
const member = { uid: 'u1', email: 'sam@example.com', displayName: null }

const game = (ids: string[] = []): GameState => ({
  version: 1, day: TODAY, swipesToday: 0, seenToday: [], approvedToday: [], totals: { approved: ids.length, denied: 0 },
  matches: ids.map((id) => ({ id, at: '2026-12-10T18:00:00.000Z' })),
})

type Respond = (uid: string, local: GameState) => SyncOutcome
function fakeSync(respond: Respond = (_uid, local) => ({ status: 'merge', progress: local })) {
  return {
    sync: vi.fn<ProgressSync['sync']>(async (uid, local) => respond(uid, local)),
    reset: vi.fn<ProgressSync['reset']>(async () => {}),
  }
}

function start({ sync = fakeSync(), auth = fakeAuth(member), saved, profile, signedIn = true }: {
  sync?: ReturnType<typeof fakeSync> | null
  auth?: ReturnType<typeof fakeAuth>
  saved?: GameState
  profile?: PlayerProfile
  signedIn?: boolean
} = {}) {
  const storage = memoryStorage({
    [INTRO_KEY]: '1',
    ...(signedIn ? { [SIGNED_IN_HINT]: '1' } : {}),
    ...(saved ? { [STORAGE_KEY]: JSON.stringify(saved) } : {}),
    ...(profile ? { [PROFILE_KEY]: JSON.stringify(profile) } : {}),
  })
  render(<App buildings={buildings} storage={storage} auth={auth} now={now} rand={() => 0} progressSync={sync} />)
  return { sync, auth, storage, onDevice: () => JSON.parse(storage.get(STORAGE_KEY) ?? 'null') as GameState | null }
}

const setVisibility = (value: 'hidden' | 'visible') => {
  Object.defineProperty(document, 'visibilityState', { value, configurable: true })
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
}

afterEach(() => {
  vi.useRealTimers()
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
})

describe("saving progress to a signed-in player's account", () => {
  it("at launch, sends what's on the device and takes in what the account has", async () => {
    const sync = fakeSync(() => ({ status: 'merge', progress: game([second.id, third.id]) }))
    const { onDevice } = start({ sync, saved: game([first.id]) })
    expect(await screen.findByRole('button', { name: 'Portfolio 3' })).toBeInTheDocument()
    expect(sync.sync).toHaveBeenCalledTimes(1)
    expect(sync.sync.mock.calls[0][0]).toBe('u1')
    expect(sync.sync.mock.calls[0][1].matches.map((m) => m.id)).toEqual([first.id])
    expect(onDevice()!.matches.map((m) => m.id).sort()).toEqual([first.id, second.id, third.id].sort())
  })

  it('the portfolio page says it is saved to the account', async () => {
    const user = userEvent.setup()
    start({ saved: game([first.id]) })
    await user.click(await screen.findByRole('button', { name: 'Portfolio 1' }))
    expect(await screen.findByText(/Saved to your BuildSD account\./)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save it to a BuildSD account' })).not.toBeInTheDocument()
  })

  it('the You page says what is saved to the account, and that the name is not', async () => {
    const user = userEvent.setup()
    start()
    await user.click(screen.getByRole('button', { name: 'You' }))
    expect(await screen.findByText('Your portfolio and dating profile are saved to this account. Your name stays on this device.')).toBeInTheDocument()
    // The footer doesn't then claim they stay on the device.
    expect(screen.queryByText(/stay on this device/)).not.toBeInTheDocument()
  })

  it('does nothing for a player who is not signed in', async () => {
    const { sync } = start({ auth: fakeAuth(null), signedIn: false })
    await screen.findByRole('button', { name: 'Portfolio' })
    await Promise.resolve()
    expect(sync!.sync).not.toHaveBeenCalled()
  })

  it('starts when the player signs in', async () => {
    const user = userEvent.setup()
    const sync = fakeSync(() => ({ status: 'merge', progress: game([second.id]) }))
    start({ sync, auth: fakeAuth(null), signedIn: false })
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    const sheet = within(screen.getByRole('dialog', { name: 'BuildSD account' }))
    await user.type(sheet.getByLabelText('Email'), 'sam@example.com')
    await user.type(sheet.getByLabelText('Password'), 'right-password')
    await user.click(sheet.getByRole('button', { name: 'Sign in' }))
    expect(await sheet.findByText(/is saved to your account/)).toBeInTheDocument()
    expect(sync.sync).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Portfolio 1' })).toBeInTheDocument()
  })

  it(`saves ${SAVE_AFTER_MS / 1000} seconds after the last swipe, not after every one`, async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { sync } = start()
    await vi.waitFor(() => expect(sync!.sync).toHaveBeenCalledTimes(1))

    await user.click(screen.getByRole('button', { name: /^Deny / }))
    await act(() => vi.advanceTimersByTimeAsync(SAVE_AFTER_MS - 1000))
    await user.click(screen.getByRole('button', { name: /^Deny / }))
    await act(() => vi.advanceTimersByTimeAsync(SAVE_AFTER_MS - 1000))
    expect(sync!.sync).toHaveBeenCalledTimes(1)
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(sync!.sync).toHaveBeenCalledTimes(2)
    expect(sync!.sync.mock.calls[1][1].seenToday).toHaveLength(2)
  })

  it('saves at once when the app is hidden with unsaved swipes, and only then', async () => {
    const user = userEvent.setup()
    const { sync } = start()
    await vi.waitFor(() => expect(sync!.sync).toHaveBeenCalledTimes(1))
    setVisibility('hidden')
    expect(sync!.sync).toHaveBeenCalledTimes(1) // nothing new to save
    setVisibility('visible')

    await user.click(screen.getByRole('button', { name: /^Deny / }))
    setVisibility('hidden')
    await vi.waitFor(() => expect(sync!.sync).toHaveBeenCalledTimes(2))
    expect(sync!.sync.mock.calls[1][2]).toEqual({ keepalive: true })
  })

  it('checks the account again when the player comes back after a while', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    let theirs = game()
    const sync = fakeSync(() => ({ status: 'merge', progress: theirs }))
    start({ sync })
    await vi.waitFor(() => expect(sync.sync).toHaveBeenCalledTimes(1))

    setVisibility('hidden')
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_AFTER_MS / 2))
    setVisibility('visible')
    expect(sync.sync).toHaveBeenCalledTimes(1) // back too soon to bother

    setVisibility('hidden')
    theirs = game([second.id]) // matched on another device meanwhile
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_AFTER_MS))
    setVisibility('visible')
    expect(await screen.findByRole('button', { name: 'Portfolio 1' })).toBeInTheDocument()
    expect(sync.sync).toHaveBeenCalledTimes(2)
  })

  it("shows the account's game instead of the device's when told to replace it", async () => {
    const sync = fakeSync(() => ({ status: 'replace', progress: game([third.id]) }))
    const { onDevice } = start({ sync, saved: game([first.id, second.id]) })
    expect(await screen.findByRole('button', { name: 'Portfolio 1' })).toBeInTheDocument()
    expect(onDevice()!.matches.map((m) => m.id)).toEqual([third.id])
  })

  it('starts over when the account was reset from another device', async () => {
    const sync = fakeSync(() => ({ status: 'replace', progress: null }))
    const { onDevice } = start({ sync, saved: game([first.id, second.id]) })
    expect(await screen.findByRole('button', { name: 'Portfolio' })).toBeInTheDocument()
    expect(onDevice()).toMatchObject({ matches: [], totals: { approved: 0, denied: 0 } })
  })

  it("keeps a swipe made while the save was on its way", async () => {
    const user = userEvent.setup()
    let answer: (o: SyncOutcome) => void = () => {}
    const sync = fakeSync()
    sync.sync.mockImplementationOnce(() => new Promise<SyncOutcome>((resolve) => (answer = resolve)))
    start({ sync })
    await vi.waitFor(() => expect(sync.sync).toHaveBeenCalledTimes(1))
    await user.click(screen.getByRole('button', { name: /^Approve / })) // rand 0: a match
    await user.click(screen.getByRole('button', { name: 'Keep swiping' }))
    await act(async () => answer({ status: 'merge', progress: game([third.id]) }))
    expect(await screen.findByRole('button', { name: 'Portfolio 2' })).toBeInTheDocument()
    expect(screen.getByText('9 approvals')).toBeInTheDocument()
  })

  it("tells the account about a reset, and warns that it reaches every device", async () => {
    const user = userEvent.setup()
    const { sync, onDevice } = start({ saved: game([first.id]) })
    await screen.findByRole('button', { name: 'Portfolio 1' })
    await user.click(screen.getByRole('button', { name: 'You' }))
    expect(screen.getByText(/removes every match from your portfolio, on every device/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reset progress' }))
    await user.click(screen.getByRole('button', { name: 'Tap again to remove all matches, on every device' }))
    expect(sync!.reset).toHaveBeenCalledWith('u1')
    expect(screen.getByRole('button', { name: 'Portfolio' })).toBeInTheDocument()
    expect(onDevice()!.matches).toEqual([])
  })

  it('a reset on a signed-out device stays on the device', async () => {
    const user = userEvent.setup()
    const { sync } = start({ auth: fakeAuth(null), signedIn: false, saved: game([first.id]) })
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(screen.getByRole('button', { name: 'Reset progress' }))
    await user.click(screen.getByRole('button', { name: 'Tap again to remove all matches' }))
    expect(sync!.reset).not.toHaveBeenCalled()
  })

  it('says so when a save fails, and tries again a minute later', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    let online = false
    const sync = fakeSync((_uid, local) => (online ? { status: 'merge', progress: local } : { status: 'failed' }))
    start({ sync })
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(await screen.findByRole('button', { name: 'Account' }))
    const sheet = within(screen.getByRole('dialog', { name: 'BuildSD account' }))
    expect(await sheet.findByText(/Couldn’t reach BuildSD to save your portfolio/)).toBeInTheDocument()

    online = true
    await act(() => vi.advanceTimersByTimeAsync(RETRY_AFTER_MS))
    expect(await sheet.findByText(/is saved to your account/)).toBeInTheDocument()
    expect(sync.sync).toHaveBeenCalledTimes(2)
  })

  it("doesn't promise saving where this build or server can't do it", async () => {
    const user = userEvent.setup()
    const noApi = fakeSync(() => ({ status: 'off' }))
    start({ sync: noApi, saved: game([first.id]) })
    await user.click(screen.getByRole('button', { name: 'You' }))
    await user.click(await screen.findByRole('button', { name: 'Account' }))
    expect(await screen.findByText(/stays on this device for now/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByText(/are saved to this account/)).not.toBeInTheDocument()
    // And a reset there is not described as reaching every device.
    await user.click(screen.getByRole('button', { name: 'Reset progress' }))
    expect(screen.getByRole('button', { name: 'Tap again to remove all matches' })).toBeInTheDocument()
  })

  it('drops a reply that arrives after the player signed out', async () => {
    let answer: (o: SyncOutcome) => void = () => {}
    const sync = fakeSync()
    sync.sync.mockImplementationOnce(() => new Promise<SyncOutcome>((resolve) => (answer = resolve)))
    const auth = fakeAuth(member)
    const { onDevice } = start({ sync, auth, saved: game([first.id]) })
    await vi.waitFor(() => expect(sync.sync).toHaveBeenCalledTimes(1))
    await act(() => auth.signOut())
    await act(async () => answer({ status: 'replace', progress: null }))
    // The portfolio on the device is untouched, on screen and in storage.
    expect(screen.getByRole('button', { name: 'Portfolio 1' })).toBeInTheDocument()
    expect(onDevice()!.matches.map((m) => m.id)).toEqual([first.id])
  })

  describe('the dating profile', () => {
    const EARLY = '2026-12-10T08:00:00.000Z'
    const LATE = '2026-12-12T08:00:00.000Z'
    const mine: PlayerProfile = {
      version: 1,
      name: 'Swipe Fan',
      avatar: 'trolley',
      answers: [{ prompt: 'ideal-neighborhood', answer: 'trolley-line' }, { prompt: 'dealbreaker', answer: 'blank-walls' }, { prompt: 'love-language', answer: 'bike-lanes' }],
      lookingFor: { types: [], heights: [], stages: [], extras: [] },
      updatedAt: EARLY,
    }
    const { name: _name, ...record } = mine
    const withProfile = (profile?: ProfileRecord) => fakeSync((_uid, local) => ({ status: 'merge', progress: local, ...(profile ? { profile } : {}) }))
    const openYou = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'You' }))

    it('goes out with the save, without the name', async () => {
      const { sync } = start({ profile: mine })
      await vi.waitFor(() => expect(sync!.sync).toHaveBeenCalledTimes(1))
      expect(sync!.sync.mock.calls[0][2]).toEqual({ keepalive: false, profile: record })
      expect(JSON.stringify(sync!.sync.mock.calls[0][2])).not.toContain('Swipe Fan')
    })

    it('is not mentioned by a device that never had one', async () => {
      const { sync } = start()
      await vi.waitFor(() => expect(sync!.sync).toHaveBeenCalledTimes(1))
      expect(sync!.sync.mock.calls[0][2]).toEqual({ keepalive: false })
    })

    it("a newer edit from another device shows up here, under this device's name", async () => {
      const user = userEvent.setup()
      const { storage } = start({ profile: mine, sync: withProfile({ ...record, avatar: 'sun', updatedAt: LATE }) })
      await vi.waitFor(() => expect(loadProfile(storage)).toEqual({ ...mine, avatar: 'sun', updatedAt: LATE }))
      await openYou(user)
      expect(screen.getByRole('heading', { name: 'Swipe Fan' })).toBeInTheDocument()
    })

    it('arrives on a device that has none', async () => {
      const user = userEvent.setup()
      const { storage } = start({ sync: withProfile({ ...record, updatedAt: LATE }) })
      await vi.waitFor(() => expect(loadProfile(storage)).toEqual({ ...mine, name: '', updatedAt: LATE }))
      await openYou(user)
      expect(screen.getByRole('heading', { name: 'Anonymous admirer' })).toBeInTheDocument()
      expect(screen.getByText('Right on the trolley line')).toBeInTheDocument()
    })

    it("an older edit from the account doesn't undo this device's", async () => {
      const { sync, storage } = start({ profile: { ...mine, updatedAt: LATE }, sync: withProfile({ ...record, avatar: 'sun', updatedAt: EARLY }) })
      await vi.waitFor(() => expect(sync!.sync).toHaveBeenCalledTimes(1))
      expect(loadProfile(storage)).toEqual({ ...mine, updatedAt: LATE })
    })

    it('goes when it was deleted on another device since', async () => {
      const user = userEvent.setup()
      const { storage } = start({ profile: mine, sync: withProfile({ deleted: true, updatedAt: LATE }) })
      await vi.waitFor(() => expect(loadProfile(storage)).toBeNull())
      await openYou(user)
      expect(screen.getByRole('button', { name: 'Make your profile' })).toBeInTheDocument()
    })

    it('deleting it here is saved to the account, and resetting progress leaves it alone', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      const { sync, storage } = start({ profile: mine })
      await vi.waitFor(() => expect(sync!.sync).toHaveBeenCalledTimes(1))
      await openYou(user)

      // A reset empties the game, not the profile.
      await user.click(screen.getByRole('button', { name: 'Reset progress' }))
      await user.click(screen.getByRole('button', { name: /^Tap again to remove all matches/ }))
      expect(loadProfile(storage)).toEqual(mine)

      await openYou(user)
      await user.click(screen.getByRole('button', { name: 'Delete profile' }))
      await user.click(screen.getByRole('button', { name: 'Tap again to delete your profile' }))
      await act(() => vi.advanceTimersByTimeAsync(SAVE_AFTER_MS))
      const sent = sync!.sync.mock.calls.at(-1)![2]
      expect(sent?.profile).toEqual({ deleted: true, updatedAt: now().toISOString() })
    })
  })
})
