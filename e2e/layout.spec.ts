import { expect, test } from '@playwright/test'
import { BUILDING_IDS, YESTERDAY, expectFitsWidth, matchesWith, open, progress, tab } from './helpers'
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

test('the top bar and the tab bar fit at every width from 320 to 430px with their longest contents', async ({ page }) => {
  // A three-digit streak that still needs today's swipe, and a two-digit portfolio count.
  await open(page, { progress: progress({ matches: matchesWith(BUILDING_IDS.slice(0, 10)), streak: { count: 365, lastDay: YESTERDAY } }) })
  await page.getByText('365-day').waitFor()
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('button')).toHaveText(['Swipe', 'Portfolio 10', 'Leaderboards', 'You'])
  const sweep = async (view: string) => {
    for (let width = 320; width <= 430; width++) {
      await page.setViewportSize({ width, height: 760 })
      await expectFitsWidth(page, `the bars on the ${view} page`)
    }
  }
  await sweep('swiping')
  await tab(page, 'Portfolio').click()
  await sweep('portfolio')
  await tab(page, 'You').click()
  await sweep('You')
})

test('the tab bar stays at the bottom of the screen on a long page', async ({ page }) => {
  await open(page, { progress: progress({ matches: matchesWith(BUILDING_IDS) }) })
  await tab(page, 'Portfolio').click()
  const bottomGap = () =>
    page.evaluate(() => Math.round(window.innerHeight - document.querySelector('.tabbar')!.getBoundingClientRect().bottom))
  expect(await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight), 'the page is long enough to scroll').toBe(true)
  expect(await bottomGap()).toBe(0)
  await page.mouse.wheel(0, 400)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  expect(await bottomGap()).toBe(0)
})

for (const size of [{ width: 390, height: 664 }, { width: 360, height: 640 }, { width: 375, height: 553 }]) {
  test(`the whole deck fits a ${size.width}×${size.height} screen without scrolling`, async ({ page }) => {
    await page.setViewportSize(size)
    await open(page)
    await page.getByRole('button', { name: /^Approve / }).waitFor()
    const m = await page.evaluate(() => {
      const bottom = (selector: string) => Math.round(document.querySelector(selector)!.getBoundingClientRect().bottom)
      const top = (selector: string) => Math.round(document.querySelector(selector)!.getBoundingClientRect().top)
      return { scroll: document.documentElement.scrollHeight, view: window.innerHeight, actions: bottom('.actions'), tabbar: top('.tabbar'), photo: Math.round(document.querySelector('.slot-top .card-photo')!.getBoundingClientRect().height) }
    })
    expect(m.scroll, 'the page does not scroll').toBeLessThanOrEqual(m.view)
    expect(m.actions, 'the Approve and Deny buttons sit above the tab bar').toBeLessThanOrEqual(m.tabbar)
    expect(m.photo, "the building's picture keeps a useful height").toBeGreaterThanOrEqual(110)
  })
}
