import { mkdirSync } from 'node:fs'
import { test } from '@playwright/test'
import { SCREENS } from './screens'

// Not a check: saves a picture of every screen so a person (or an agent) can look at them.
// Run: npm run shots            (phone size, into shots/)
//      SHOTS=1280 npm run shots (any other width)
const width = Number(process.env.SHOTS) || 390

test.describe('pictures of every screen', () => {
  for (const [i, screen] of SCREENS.entries()) {
    test(screen.name, async ({ page }) => {
      await page.setViewportSize({ width, height: width > 600 ? 800 : 844 })
      await screen.go(page)
      await page.waitForTimeout(150)
      mkdirSync('shots', { recursive: true })
      const file = `${String(i + 1).padStart(2, '0')}-${screen.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`
      await page.screenshot({ path: `shots/${file}-${width}.png`, fullPage: true })
    })
  }
})
