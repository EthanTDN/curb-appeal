import { useCallback, useEffect, useState } from 'react'
import { SIGNED_IN_HINT, type AccountUser, type AuthService } from './auth'
import type { KeyValue } from '../game/storage'

export type AccountState =
  | { status: 'off' } // sign-in isn't set up for this build
  | { status: 'unknown' } // not loaded yet (signed out as far as the device knows)
  | { status: 'signed-out' }
  | { status: 'signed-in'; user: AccountUser }

/**
 * Tracks the signed-in BuildSD account. Firebase starts right away only if this device was
 * signed in last time; otherwise it waits until the player opens the sign-in sheet.
 */
export function useAccount(service: AuthService | null, kv: KeyValue) {
  const [state, setState] = useState<AccountState>(service ? { status: 'unknown' } : { status: 'off' })
  const [wanted, setWanted] = useState(() => !!service && kv.get(SIGNED_IN_HINT) === '1')

  useEffect(() => {
    if (!service || !wanted) return
    return service.onChange((user) => {
      if (user) kv.set(SIGNED_IN_HINT, '1')
      else kv.remove(SIGNED_IN_HINT)
      setState(user ? { status: 'signed-in', user } : { status: 'signed-out' })
    })
  }, [service, wanted, kv])

  /** Start Firebase (e.g. when the sign-in sheet opens). */
  const activate = useCallback(() => setWanted(true), [])
  return { state, activate }
}
