// Sign-in with BuildSD accounts. BuildSD uses Firebase Authentication (email + password),
// and Curb Appeal signs in against the same Firebase project, so the same accounts work.
// The UI talks to the small AuthService interface; tests use a fake.
import { retryImport } from '../retryImport'

export interface AccountUser {
  uid: string
  email: string | null
  displayName: string | null
}

export interface AuthService {
  /** Calls back with the current user (or null) now and on every change. Returns unsubscribe. */
  onChange(callback: (user: AccountUser | null) => void): () => void
  signIn(email: string, password: string): Promise<void>
  resetPassword(email: string): Promise<void>
  signOut(): Promise<void>
  /**
   * A fresh sign-in token to send to the API (API.md), or null when nobody is signed in.
   * The API checks it; the app never looks inside.
   */
  getToken(): Promise<string | null>
}

export interface FirebaseSettings {
  apiKey: string
  authDomain: string
  projectId: string
  appId: string
}

/** Firebase settings from the build environment, or null when sign-in isn't set up. */
export function firebaseSettings(env: Record<string, string | undefined> = import.meta.env): FirebaseSettings | null {
  const s = {
    apiKey: env.VITE_FIREBASE_API_KEY ?? '',
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
    projectId: env.VITE_FIREBASE_PROJECT_ID ?? '',
    appId: env.VITE_FIREBASE_APP_ID ?? '',
  }
  return Object.values(s).every((v) => v.trim()) ? s : null
}

/** Plain-language message for a Firebase Auth error code. */
export function authErrorMessage(code: string): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'That email and password don’t match a BuildSD account.'
    case 'auth/invalid-email':
      return 'That doesn’t look like an email address.'
    case 'auth/missing-password':
      return 'Enter your password.'
    case 'auth/user-disabled':
      return 'This BuildSD account has been turned off. Contact BuildSD for help.'
    case 'auth/too-many-requests':
      return 'Too many tries. Wait a few minutes, or reset your password.'
    case 'auth/network-request-failed':
      return 'Couldn’t reach BuildSD. Check your connection and try again.'
    default:
      return 'Something went wrong signing in. Try again.'
  }
}

export function errorCode(e: unknown): string {
  return typeof e === 'object' && e !== null && 'code' in e ? String((e as { code: unknown }).code) : ''
}

/** Remembers on the device that someone is signed in, so Firebase only loads when needed. */
export const SIGNED_IN_HINT = 'curb-appeal:signed-in'

/**
 * The real service. The Firebase SDK (~60 KB gzipped) is imported only when first used,
 * so people who never sign in don't download it.
 */
export function firebaseAuthService(settings: FirebaseSettings): AuthService {
  let ready: Promise<typeof import('./firebase')> | null = null
  const firebase = retryImport(() => import('./firebase'))
  // A failed download is forgotten, so the next sign-in tries again (afresh: retryImport.ts).
  const load = () =>
    (ready ??= firebase()
      .then((m) => (m.start(settings), m))
      .catch((error: unknown) => {
        ready = null
        throw error
      }))

  return {
    onChange(callback) {
      let stop: (() => void) | null = null
      let cancelled = false
      load().then((m) => {
        if (!cancelled) stop = m.watch(callback)
      })
      return () => {
        cancelled = true
        stop?.()
      }
    },
    async signIn(email, password) {
      await (await load()).signIn(email, password)
    },
    async resetPassword(email) {
      await (await load()).resetPassword(email)
    },
    async signOut() {
      await (await load()).signOut()
    },
    async getToken() {
      return (await load()).token()
    },
  }
}
