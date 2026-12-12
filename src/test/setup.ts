import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// Some tests (worker/) run in plain Node, without a browser window.
const browser = typeof window !== 'undefined'

afterEach(() => {
  if (!browser) return
  cleanup()
  localStorage.clear()
})

// Tests run with reduced motion, so swipes apply instantly instead of after the fly-out animation.
if (browser) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  })
}
