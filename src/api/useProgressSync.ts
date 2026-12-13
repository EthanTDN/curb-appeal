import { useCallback, useEffect, useRef, useState } from 'react'
import type { GameState } from '../game/game'
import type { ProfileRecord } from '../game/profile'
import type { ProgressSync, SyncOutcome } from './sync'

/** A save goes out this long after the last swipe (and at once when the app is hidden). */
export const SAVE_AFTER_MS = 15_000
/** After a failed save, try again this much later. */
export const RETRY_AFTER_MS = 60_000
/** Coming back to the app after this long checks the account for progress from other devices. */
export const REFRESH_AFTER_MS = 5 * 60_000

export type SyncStatus = 'off' | 'idle' | 'saving' | 'saved' | 'failed'

/**
 * Syncs with the account when someone signs in (or the app opens signed in), a little after
 * each swipe, when the app is hidden, and when it comes back after a while.
 */
export function useProgressSync({ sync, uid, getState, getProfile, apply, doc = document }: {
  sync: ProgressSync | null
  /** The signed-in account, or null. */
  uid: string | null
  /** What's on the device right now. */
  getState: () => GameState
  /** What the device has to say about the dating profile (localRecord), if the app syncs it. */
  getProfile?: () => ProfileRecord | null
  /** Takes what came back from the account. */
  apply: (outcome: Extract<SyncOutcome, { status: 'merge' | 'replace' }>) => void
  doc?: Document
}) {
  const [status, setStatus] = useState<SyncStatus>(sync ? 'idle' : 'off')
  const live = useRef({ uid, getState, getProfile, apply })
  live.current = { uid, getState, getProfile, apply }
  const busy = useRef(false)
  const again = useRef(false)
  const dirty = useRef(false)
  const lastSync = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const run = useCallback(
    async (keepalive = false): Promise<void> => {
      if (!sync || !live.current.uid) return
      if (busy.current) {
        again.current = true
        return
      }
      busy.current = true
      clearTimeout(timer.current)
      try {
        do {
          again.current = false
          dirty.current = false
          const who: string | null = live.current.uid
          if (!who) break
          setStatus('saving')
          const profile = live.current.getProfile?.() ?? null
          const outcome = await sync.sync(who, live.current.getState(), { keepalive, ...(profile ? { profile } : {}) })
          if (live.current.uid !== who) break // signed out or switched accounts while waiting
          if (outcome.status === 'merge' || outcome.status === 'replace') {
            live.current.apply(outcome)
            lastSync.current = Date.now()
            setStatus('saved')
          } else {
            setStatus(outcome.status)
            if (outcome.status === 'failed') {
              dirty.current = true
              timer.current = setTimeout(() => void run(), RETRY_AFTER_MS)
            }
            break
          }
        } while (again.current)
      } finally {
        busy.current = false
      }
    },
    [sync],
  )

  // Signing in, or opening the app already signed in.
  useEffect(() => {
    if (!sync) return
    if (uid) void run()
    else setStatus('idle')
    return () => clearTimeout(timer.current)
  }, [sync, uid, run])

  useEffect(() => {
    if (!sync) return
    const onVisibility = () => {
      if (doc.visibilityState === 'hidden') {
        if (dirty.current) void run(true)
      } else if (Date.now() - lastSync.current > REFRESH_AFTER_MS) {
        void run()
      }
    }
    doc.addEventListener('visibilitychange', onVisibility)
    return () => doc.removeEventListener('visibilitychange', onVisibility)
  }, [sync, run, doc])

  /** Call after every change to the game, or to the dating profile, on this device. */
  const changed = useCallback(() => {
    if (!sync || !live.current.uid) return
    dirty.current = true
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void run(), SAVE_AFTER_MS)
  }, [sync, run])

  /** Call after "Reset progress": the account's saved game goes too. */
  const reset = useCallback(() => {
    const who = live.current.uid
    if (!sync || !who) return
    clearTimeout(timer.current)
    dirty.current = false
    void sync.reset(who)
  }, [sync])

  return { status, changed, reset }
}
