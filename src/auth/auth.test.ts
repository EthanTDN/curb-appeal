import { describe, expect, it, vi } from 'vitest'

const loaded = vi.fn()
vi.mock('./firebase', () => {
  loaded()
  return {
    start: vi.fn(),
    watch: vi.fn((cb: (u: unknown) => void) => { cb(null); return () => {} }),
    signIn: vi.fn(async () => {}),
    resetPassword: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
    token: vi.fn(async () => 'a-token'),
  }
})

import { authErrorMessage, errorCode, firebaseAuthService, firebaseSettings } from './auth'

const env = {
  VITE_FIREBASE_API_KEY: 'key',
  VITE_FIREBASE_AUTH_DOMAIN: 'example.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'example',
  VITE_FIREBASE_APP_ID: '1:2:web:3',
}

describe('firebaseSettings', () => {
  it('reads all four settings', () => {
    expect(firebaseSettings(env)).toEqual({ apiKey: 'key', authDomain: 'example.firebaseapp.com', projectId: 'example', appId: '1:2:web:3' })
  })

  it('turns sign-in off when any setting is missing', () => {
    expect(firebaseSettings({})).toBeNull()
    expect(firebaseSettings({ ...env, VITE_FIREBASE_APP_ID: ' ' })).toBeNull()
  })
})

describe('authErrorMessage', () => {
  it('gives the same message for a wrong password and an unknown email', () => {
    const wrong = authErrorMessage('auth/invalid-credential')
    expect(authErrorMessage('auth/user-not-found')).toBe(wrong)
    expect(authErrorMessage('auth/wrong-password')).toBe(wrong)
  })

  it('explains rate limits and network problems, with a fallback for anything else', () => {
    expect(authErrorMessage('auth/too-many-requests')).toMatch(/reset your password/)
    expect(authErrorMessage('auth/network-request-failed')).toMatch(/connection/)
    expect(authErrorMessage('auth/something-new')).toMatch(/Try again/)
  })

  it('pulls the code out of an error', () => {
    expect(errorCode({ code: 'auth/invalid-email' })).toBe('auth/invalid-email')
    expect(errorCode(new Error('x'))).toBe('')
  })
})

describe('firebaseAuthService', () => {
  it('does not load Firebase until it is used', async () => {
    const service = firebaseAuthService(firebaseSettings(env)!)
    expect(loaded).not.toHaveBeenCalled()
    await service.signIn('a@b.co', 'pw')
    expect(loaded).toHaveBeenCalledTimes(1)
    const seen: unknown[] = []
    service.onChange((u) => seen.push(u))
    await vi.waitFor(() => expect(seen).toEqual([null]))
  })

  it('hands out the sign-in token for API calls', async () => {
    expect(await firebaseAuthService(firebaseSettings(env)!).getToken()).toBe('a-token')
  })
})
