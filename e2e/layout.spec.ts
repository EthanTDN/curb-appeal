import { test } from '@playwright/test'
import { BUILDING_IDS, YESTERDAY, expectFitsWidth, matchesWith, open, progress } from './helpers'
import { SCREENS } from './screens'

// Phone widths in CSS pixels: small iPhones and old Androids, most Androids, most iPhones, large phones.
const WIDTHS = [320, 360, 390, 430]

test.describe('no screen scrolls sideways', () => {
  for (const screen of SCREENS) {
    test(screen.name, async ({ page }) => {
      await screen.go(page)
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 760 })
        await expectFitsWidth(page, screen.name)
      }
    })
  }
})

test('the top bar fits at every width from 320 to 430px with its longest contents', async ({ page }) => {
  // A three-digit streak that still needs today's swipe, and a two-digit portfolio count.
  await open(page, { progress: progress({ matches: matchesWith(BUILDING_IDS.slice(0, 10)), streak: { count: 365, lastDay: YESTERDAY } }) })
  await page.getByText('365-day').waitFor()
  const sweep = async (view: string) => {
    for (let width = 320; width <= 430; width++) {
      await page.setViewportSize({ width, height: 760 })
      await expectFitsWidth(page, `top bar on the ${view} page`)
    }
  }
  await sweep('swiping')
  await page.getByRole('button', { name: /^Portfolio/ }).click() // the button now reads "Swipe", which is wider
  await sweep('portfolio')
  await page.getByRole('button', { name: 'Make your profile' }).click()
  await sweep('profile')
})
