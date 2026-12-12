import { vi } from 'vitest'
import type { AccountUser, AuthService } from '../auth/auth'

/**
 * A stand-in for Firebase sign-in. The only password it accepts is "right-password"; the token
 * it hands out is "token-for-<uid>", or null when signed out.
 */
export function fakeAuth(start: AccountUser | null = null) {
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
    getToken: vi.fn(async () => (user ? `token-for-${user.uid}` : null)),
  } satisfies AuthService
  return service
}
