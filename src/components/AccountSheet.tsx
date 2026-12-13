import { useState, type FormEvent } from 'react'
import { authErrorMessage, errorCode, type AuthService } from '../auth/auth'
import type { SyncStatus } from '../api/useProgressSync'
import type { AccountState } from '../auth/useAccount'
import { useSound } from '../sound/SoundContext'
import { Dialog } from './Dialog'

const BUILDSD_SIGNUP = 'https://buildsd.org/account/login'

/** What the signed-in sheet says about saving, by sync status. */
const SAVING: Record<SyncStatus, string> = {
  off: 'Your portfolio stays on this device for now. Saving it to your account is coming soon.',
  idle: 'Your portfolio is saved to your account, so it follows you to any device.',
  saving: 'Saving your portfolio to your account…',
  saved: 'Your portfolio is saved to your account, so it follows you to any device.',
  failed: 'Couldn’t reach BuildSD to save your portfolio. It’s safe on this device, and we’ll try again shortly.',
}

export function AccountSheet({ state, service, saving = 'off', onClose }: {
  state: AccountState
  service: AuthService
  /** How saving progress to the account is going; 'off' where this build can't. */
  saving?: SyncStatus
  onClose: () => void
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const sound = useSound()

  const run = async (action: () => Promise<void>, success = '', chime = true) => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
      setNotice(success)
      if (chime) sound.play('success')
    } catch (e) {
      setError(authErrorMessage(errorCode(e)))
      sound.play('error')
    } finally {
      setBusy(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    run(() => service.signIn(email, password))
  }

  const reset = () => {
    if (!email.trim()) {
      setNotice('')
      setError('Enter your email above, then tap “Forgot password?” again.')
      sound.play('error')
      return
    }
    run(() => service.resetPassword(email), `If ${email.trim()} has a BuildSD account, a reset link is on its way.`)
  }

  return (
    <Dialog label="BuildSD account" onClose={onClose} className="sheet account-sheet">
      <div className="sheet-body">
        <div className="account-head">
          <h2 className="sheet-title">{state.status === 'signed-in' ? 'Your BuildSD account' : 'Sign in with BuildSD'}</h2>
          <button type="button" className="close close-inline" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>

        {state.status === 'signed-in' ? (
          <>
            <p className="account-who">Signed in as <strong>{state.user.displayName || state.user.email}</strong></p>
            <p className="account-note">{SAVING[saving]}</p>
            <div className="account-actions">
              <button type="button" className="btn btn-primary" onClick={onClose}>Done</button>
              <button type="button" className="btn" disabled={busy} onClick={() => run(() => service.signOut(), '', false)}>Sign out</button>
            </div>
          </>
        ) : (
          <form className="account-form" onSubmit={submit} noValidate>
            <p className="account-note">Use the email and password from buildsd.org, the same account as the Transit Month ride contest.</p>
            <label className="field">
              <span>Email</span>
              <input type="email" autoComplete="email" inputMode="email" value={email}
                onChange={(e) => setEmail(e.target.value)} required />
            </label>
            <label className="field">
              <span>Password</span>
              <input type="password" autoComplete="current-password" value={password}
                onChange={(e) => setPassword(e.target.value)} required />
            </label>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
            <button type="button" className="text-button" onClick={reset} disabled={busy}>Forgot password?</button>
            <p className="account-signup">
              New to BuildSD? <a href={BUILDSD_SIGNUP} target="_blank" rel="noreferrer">Create an account on buildsd.org</a>, then come back and sign in.
            </p>
          </form>
        )}

        <p className="form-error" role="alert">{error}</p>
        <p className="form-notice" role="status">{notice}</p>
      </div>
    </Dialog>
  )
}
