// Loaded on demand by auth.ts. Email/password only, so the popup/redirect code is left out.
import { initializeApp } from 'firebase/app'
import {
  browserLocalPersistence,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  type Auth,
} from 'firebase/auth'
import type { AccountUser, FirebaseSettings } from './auth'

let auth: Auth

export function start(settings: FirebaseSettings): void {
  if (auth) return
  const app = initializeApp(settings, 'curb-appeal')
  auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] })
}

export function watch(callback: (user: AccountUser | null) => void): () => void {
  return onAuthStateChanged(auth, (u) =>
    callback(u ? { uid: u.uid, email: u.email, displayName: u.displayName } : null),
  )
}

export async function signIn(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(auth, email.trim(), password)
}

export async function resetPassword(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim())
}

export async function signOut(): Promise<void> {
  await fbSignOut(auth)
}

/** The signed-in user's ID token, refreshed by Firebase when it is close to expiring. */
export async function token(): Promise<string | null> {
  // Right after a page load Firebase is still reading the saved sign-in; wait for that first.
  await auth.authStateReady()
  return auth.currentUser ? auth.currentUser.getIdToken() : null
}
