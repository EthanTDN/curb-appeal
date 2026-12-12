import { createContext, useContext, useEffect, useRef } from 'react'
import type { BackStack } from './backStack'

const Context = createContext<BackStack | null>(null)
export const BackProvider = Context.Provider

/** The game's Back handling, or null where the app was given none (tests, mostly). */
export function useBackStack(): BackStack | null {
  return useContext(Context)
}

/** While `open`, the phone's Back button calls `close` instead of leaving the game. */
export function useBackCloses(stack: BackStack | null, close: () => void, open = true): void {
  const latest = useRef(close)
  useEffect(() => {
    latest.current = close
  })
  useEffect(() => {
    if (!stack || !open) return
    return stack.add(() => latest.current())
  }, [stack, open])
}
