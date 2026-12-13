import { defineConfig } from '@playwright/test'

// Real-browser checks against the production build. Run: npm run e2e
// These cover what the unit tests can't see: real layout at phone widths, colour contrast,
// and the service worker's offline cache.
// E2E_PORT picks another port, so two worktrees of this repo can run the checks at the same time.
const PORT = Number(process.env.E2E_PORT) || 4173

export default defineConfig({
  testDir: 'e2e',
  // shots.spec.ts saves pictures instead of checking anything; it only runs through `npm run shots`.
  testIgnore: process.env.SHOTS ? [] : ['**/shots.spec.ts'],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    browserName: 'chromium',
    viewport: { width: 390, height: 844 },
    timezoneId: 'America/Los_Angeles',
    locale: 'en-US',
    reducedMotion: 'reduce',
    // Off by default so tests can intercept requests; e2e/offline.spec.ts turns it back on.
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
    trace: 'off',
  },
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    // Made-up Firebase settings, so the build has sign-in. Nothing reaches Google: the checks
    // answer Firebase's requests themselves (mockSignIn in e2e/helpers.ts).
    env: {
      // The checks play the fixed sample buildings in src/test/buildings.json, not the real list.
      FIXTURE_BUILDINGS: '1',
      VITE_FIREBASE_API_KEY: 'e2e-not-a-real-key',
      VITE_FIREBASE_AUTH_DOMAIN: 'e2e.firebaseapp.test',
      VITE_FIREBASE_PROJECT_ID: 'e2e-project',
      VITE_FIREBASE_APP_ID: '1:1:web:e2e',
    },
    url: `http://localhost:${PORT}/`,
    // Always build and serve the current code; a stale server would test an old build.
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
