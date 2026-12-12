import { mkdirSync } from 'node:fs'
import { test } from '@playwright/test'
import { SCREENS } from './screens'

// Not a check: saves a picture of every screen so a person (or an agent) can look at them.
// Run: npm run shots            (phone size, into shots/)
//      SHOTS=1280 npm run shots (any other width)
//      SHOTS=375 SHOTS_HEIGHT=553 npm run shots (a short screen; the picture is what fits on it)
//      SHOTS_CONTRAST=1 npm run shots (Windows high-contrast mode: the browser's forced colours)
//      SHOTS_TEXT=24 npm run shots (the browser's text size turned up: 16 is the usual size, 24 is 150%)
const width = Number(process.env.SHOTS) || 390
const height = Number(process.env.SHOTS_HEIGHT) || (width > 600 ? 800 : 844)
const contrast = !!process.env.SHOTS_CONTRAST
const text = Number(process.env.SHOTS_TEXT) || 0

test.describe('pictures of every screen', () => {
  for (const [i, screen] of SCREENS.entries()) {
    test(screen.name, async ({ page }) => {
      await page.setViewportSize({ width, height })
      if (contrast) await page.emulateMedia({ forcedColors: 'active' })
      await screen.go(page)
      if (text) await page.addStyleTag({ content: `html { font-size: ${text}px !important; }` })
      await page.waitForTimeout(150)
      mkdirSync('shots', { recursive: true })
      const file = `${String(i + 1).padStart(2, '0')}-${screen.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`
      const size = `${process.env.SHOTS_HEIGHT ? `${width}x${height}` : width}${contrast ? '-contrast' : ''}${text ? `-text${text}` : ''}`
      await page.screenshot({ path: `shots/${file}-${size}.png`, fullPage: !process.env.SHOTS_HEIGHT })
    })
  }
})
