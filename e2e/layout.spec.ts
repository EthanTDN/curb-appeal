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
  await page.getByText('365-day', { exact: true }).waitFor()
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('button')).toHaveText(['Swipe', 'Portfolio 10', 'Leaderboards', 'You'])
  const sweep = async (view: string) => {
    for (let width = 320; width <= 430; width++) {
      await page.setViewportSize({ width, height: 760 })
      await expectFitsWidth(page, `the bars on the ${view} page`)
    }
  }
  await sweep('swiping')
  await tab(page, 'Portfolio').click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await sweep('portfolio')
  await tab(page, 'You').click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await sweep('You')
})

test('the deck fits the narrowest phone even before the web fonts have loaded', async ({ page }) => {
  // On a slow connection the page shows its fallback fonts first, and those are wider.
  await page.route(/\.woff2$/, (route) => route.abort())
  await page.setViewportSize({ width: 320, height: 568 })
  await open(page, { progress: progress({ streak: { count: 128, lastDay: YESTERDAY } }) })
  await page.getByRole('button', { name: /^Approve / }).waitFor()
  await expectFitsWidth(page, 'the deck with fallback fonts')
})

test('a card flying off the side does not make the page scroll sideways', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, timezoneId: 'America/Los_Angeles', locale: 'en-US', reducedMotion: 'no-preference', serviceWorkers: 'block' })
  const page = await context.newPage()
  await open(page)
  const top = page.locator('.slot-top')
  const first = await top.getAttribute('class')
  expect(first).toBeTruthy()
  await page.getByRole('button', { name: /^Approve / }).click()
  // Part-way through its flight the card is past the right edge, and the page is no wider.
  await expect.poll(async () => ((await top.boundingBox())?.x ?? 0) > 200 || (await page.getByText(/^Building 2 of/).count()) > 0).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await expect(page.getByText(/^Building 2 of/)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await context.close()
})

test('the tab bar stays at the bottom of the screen on a long page', async ({ page }) => {
  await open(page, { progress: progress({ matches: matchesWith(BUILDING_IDS) }) })
  await tab(page, 'Portfolio').click()
  // The page's code loads on demand, so wait for the page itself before measuring it.
  await expect(page.getByRole('heading', { name: 'Your portfolio' })).toBeVisible()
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

test('a phone held sideways is asked to turn upright, and the game waits as it was', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const page = await context.newPage()
  await open(page)
  await page.getByRole('button', { name: /^Deny / }).click()
  await expect(page.getByText(/^Building 2 of \d+ today/)).toBeVisible()
  const notice = page.getByRole('heading', { name: 'Turn your phone upright' })
  await expect(notice).toBeHidden()

  await page.setViewportSize({ width: 844, height: 390 })
  await expect(notice).toBeVisible()
  await expect(page.locator('#root')).toBeHidden()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scroll').toBe(true)

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(notice).toBeHidden()
  await expect(page.getByText(/^Building 2 of \d+ today/)).toBeVisible()
  await context.close()
})

test('a tablet on its side, and a short window on a computer, keep the game', async ({ browser, page }) => {
  // A computer: a mouse, not a touch screen.
  await page.setViewportSize({ width: 900, height: 420 })
  await open(page)
  await expect(page.getByRole('button', { name: /^Approve / })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Turn your phone upright' })).toBeHidden()

  const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true })
  const tablet = await context.newPage()
  await open(tablet)
  await expect(tablet.getByRole('button', { name: /^Approve / })).toBeVisible()
  await expect(tablet.getByRole('heading', { name: 'Turn your phone upright' })).toBeHidden()
  await context.close()
})
