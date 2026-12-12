import { createContext, useContext, useSyncExternalStore, type MouseEvent } from 'react'
import { SILENT, type SoundPlayer } from './player'
import type { SoundName } from './sounds'

const Context = createContext<SoundPlayer>(SILENT)
export const SoundProvider = Context.Provider

/** The game's sound player; silent unless the app was given one. */
export function useSound(): SoundPlayer {
  return useContext(Context)
}

const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}

/** The sound setting as state: [on, set]. Every switch on the page stays in step. */
export function useSoundSetting(): [boolean, (on: boolean) => void] {
  const sound = useSound()
  const on = useSyncExternalStore(subscribe, sound.enabled, sound.enabled)
  return [
    on,
    (next) => {
      sound.setEnabled(next)
      listeners.forEach((fn) => fn())
      // Turning sound on answers with a sound, so the player hears that it worked.
      if (next) sound.play('tap')
    },
  ]
}

const CLICKABLE = 'button, a, [role="button"], input[type="radio"], input[type="checkbox"]'

/**
 * One listener for the whole app: anything you can press makes the small "tap" sound, unless
 * it names another one with data-sound ("none" for controls that play their own, such as
 * Approve and Deny). Labels are skipped: the browser clicks their input next, which is heard.
 */
export function soundForClick(e: MouseEvent, sound: SoundPlayer): void {
  const el = (e.target as Element).closest?.(CLICKABLE)
  if (!el || el.hasAttribute('disabled')) return
  const name = el.getAttribute('data-sound') ?? 'tap'
  if (name !== 'none') sound.play(name as SoundName)
}
