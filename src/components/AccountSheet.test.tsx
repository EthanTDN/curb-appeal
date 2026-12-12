import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../App'
import raw from '../data/buildings.json'
import type { Building } from '../data/schema'
import { SIGNED_IN_HINT, type AccountUser, type AuthService } from '../auth/auth'
import { INTRO_KEY, memoryStorage } from '../game/storage'

const buildings = raw as Building[]

function fakeAuth(start: AccountUser | null = null) {
  let user = start
  const listeners = new Set<(u: AccountUser | null) => void>()
  const emit = () => listeners.forEach((l) => l(user))
  const service = {
    onChange: vi.fn((cb: (u: AccountUser | null) => void) => {
      listeners.add(cb)
      queueMicrotask(() => cb(user))
      return () => void listeners.delete(cb)
    }),
    signIn: vi.fn(async (email: string, password: string) => {
      if (password !== 'right-password') throw { code: 'auth/invalid-credential' }
      user = { uid: 'u1', email, displayName: null }
      emit()
    }),
    resetPassword: vi.fn(async () => {}),
    signOut: vi.fn(async () => {
      user = null
      emit()
    }),
  } satisfies AuthService
  return service
}

const sheet = () => within(screen.getByRole('dialog', { name: 'BuildSD account' }))

const now = () => new Date('2026-12-12T09:00:00')

async function openPortfolio(auth: AuthService | null, storage = memoryStorage({ [INTRO_KEY]: '1' })) {
  const user = userEvent.setup()
  render(<App buildings={buildings} storage={storage} auth={auth} now={now} rand={() => 0.999} />)
  await user.click(screen.getByRole('button', { name: 'Portfolio 0' }))
  return { user, storage }
}

describe('BuildSD sign-in', () => {
  it('stays hidden when sign-in is not set up', async () => {
    await openPortfolio(null)
    expect(screen.queryByText(/BuildSD account/)).not.toBeInTheDocument()
  })

  it('loads the account service only when the player opens sign-in', async () => {
    const auth = fakeAuth()
    const { user } = await openPortfolio(auth)
    expect(auth.onChange).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(auth.onChange).toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'BuildSD account' })).toBeInTheDocument()
  })

  it('shows a clear error for a wrong password, then signs in', async () => {
    const auth = fakeAuth()
    const { user, storage } = await openPortfolio(auth)
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    await user.type(screen.getByLabelText('Email'), 'fan@example.com')
    await user.type(screen.getByLabelText('Password'), 'nope')
    await user.click(sheet().getByRole('button', { name: 'Sign in' }))
    expect(screen.getByRole('alert')).toHaveTextContent('don’t match a BuildSD account')

    await user.clear(screen.getByLabelText('Password'))
    await user.type(screen.getByLabelText('Password'), 'right-password')
    await user.click(sheet().getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Your BuildSD account')).toBeInTheDocument()
    expect(auth.signIn).toHaveBeenLastCalledWith('fan@example.com', 'right-password')
    expect(storage.get(SIGNED_IN_HINT)).toBe('1')

    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.getByText(/Signed in as/)).toHaveTextContent('fan@example.com')
  })

  it('sends a password reset only once an email is entered', async () => {
    const auth = fakeAuth()
    const { user } = await openPortfolio(auth)
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    await user.click(screen.getByRole('button', { name: 'Forgot password?' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter your email')
    expect(auth.resetPassword).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Email'), 'fan@example.com')
    await user.click(screen.getByRole('button', { name: 'Forgot password?' }))
    expect(auth.resetPassword).toHaveBeenCalledWith('fan@example.com')
    expect(screen.getByText(/a reset link is on its way/)).toBeInTheDocument()
  })

  it('points new players to buildsd.org instead of creating accounts here', async () => {
    const { user } = await openPortfolio(fakeAuth())
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByRole('link', { name: 'Create an account on buildsd.org' })).toHaveAttribute('href', 'https://buildsd.org/account/login')
  })

  it('restores a signed-in player on the next visit and signs out', async () => {
    const auth = fakeAuth({ uid: 'u1', email: 'fan@example.com', displayName: 'Fan' })
    const storage = memoryStorage({ [SIGNED_IN_HINT]: '1', [INTRO_KEY]: '1' })
    const { user } = await openPortfolio(auth, storage)
    expect(await screen.findByText(/Signed in as/)).toHaveTextContent('Fan')

    await user.click(screen.getByRole('button', { name: 'Account' }))
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(await sheet().findByText('Sign in with BuildSD')).toBeInTheDocument()
    expect(storage.get(SIGNED_IN_HINT)).toBeNull()
  })
})
