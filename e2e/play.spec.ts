import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { ID_TOKEN, TODAY, mockSignIn, newAccount, open, signIn } from './helpers'

const approve = /^Approve /

test('a first visit: intro, a match, and the match is still there after a reload', async ({ page }) => {
  await open(page, { firstVisit: true, alwaysMatch: true })
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(page.getByText('10 approvals')).toBeVisible()

  await page.getByRole('button', { name: approve }).click()
  const match = page.getByRole('dialog', { name: "It's a match" })
  await expect(match).toBeVisible()
  await match.getByRole('button', { name: 'Keep swiping' }).click()
  await expect(page.getByText('9 approvals')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Portfolio 1' })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('button', { name: 'Portfolio 1' })).toBeVisible()
  await expect(page.getByText('9 approvals')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0) // the intro doesn't come back
})

test('denying is free', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: /^Deny / }).click()
  await expect(page.getByText(/^Building 2 of \d+ today/)).toBeVisible()
  await expect(page.getByText('10 approvals')).toBeVisible()
})

test('a failed download of the building list can be retried', async ({ page }) => {
  await page.route(/buildings-[\w-]+\.json$/, (route) => route.abort())
  await open(page)
  await expect(page.getByRole('heading', { name: "Couldn't load the buildings" })).toBeVisible()
  await page.unroute(/buildings-[\w-]+\.json$/)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('button', { name: approve })).toBeVisible()
})

test('swipes are sent to the API in batches, and when the app is hidden', async ({ page }) => {
  const batches: { device: string; events: { building: string; direction: string; matched: boolean; day: string }[] }[] = []
  await page.route('**/api/swipes', async (route) => {
    batches.push(route.request().postDataJSON())
    await route.fulfill({ json: { accepted: batches.at(-1)!.events.length } })
  })
  await open(page)
  const deny = page.getByRole('button', { name: /^Deny / })

  // Nothing is sent until five swipes are waiting.
  for (let i = 0; i < 4; i++) await deny.click()
  expect(batches).toHaveLength(0)
  await deny.click()
  await expect.poll(() => batches.length).toBe(1)
  expect(batches[0].device).toMatch(/^[0-9a-f-]{36}$/)
  expect(batches[0].events).toHaveLength(5)
  expect(new Set(batches[0].events.map((e) => e.building)).size).toBe(5)
  for (const e of batches[0].events) expect(e).toMatchObject({ direction: 'deny', matched: false, day: TODAY })

  // One more swipe waits, until the player leaves the app.
  await page.getByRole('button', { name: /^Approve / }).click()
  expect(batches).toHaveLength(1)
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(() => batches.length).toBe(2)
  expect(batches[1].device).toBe(batches[0].device)
  expect(batches[1].events).toHaveLength(1)
  expect(batches[1].events[0].direction).toBe('approve')
  expect(await page.evaluate(() => localStorage.getItem('curb-appeal:outbox'))).toBeNull()
})

test('swipes wait on the device while the API is unreachable, and go out at the next launch', async ({ page }) => {
  let online = false
  const batches: { events: unknown[] }[] = []
  await page.route('**/api/swipes', async (route) => {
    if (!online) return route.abort()
    batches.push(route.request().postDataJSON())
    await route.fulfill({ json: { accepted: 5 } })
  })
  await open(page)
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: /^Deny / }).click()
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('curb-appeal:outbox') ?? '[]').length)).toBe(5)

  online = true
  await page.reload()
  await expect.poll(() => batches.length).toBe(1)
  expect(batches[0].events).toHaveLength(5)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('curb-appeal:outbox'))).toBeNull()
})

test("a signed-in player's portfolio is saved to the account, shows up on a second device, and a reset reaches both", async ({ page, browser, baseURL }) => {
  const account = newAccount()
  const hide = (p: typeof page) =>
    p.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })

  // The phone: one match made before signing in.
  await mockSignIn(page, account)
  await open(page, { alwaysMatch: true })
  await page.getByRole('button', { name: approve }).click()
  await page.getByRole('button', { name: 'Keep swiping' }).click()
  expect(account.requests).toHaveLength(0) // nothing is sent for a signed-out player

  // Signing in adds it to the account.
  await signIn(page)
  await expect.poll(() => account.progress?.matches.length).toBe(1)

  // A match made after that is saved when the player leaves the app.
  await page.getByRole('button', { name: 'Swipe', exact: true }).click()
  await page.getByRole('button', { name: approve }).click()
  await page.getByRole('button', { name: 'Keep swiping' }).click()
  await hide(page)
  await expect.poll(() => account.progress?.matches.length).toBe(2)
  for (const request of account.requests) expect(request).toEqual({ method: 'PUT', authorization: `Bearer ${ID_TOKEN}` })

  // The laptop: a fresh browser with nothing saved.
  const other = await browser.newContext({ baseURL, viewport: { width: 1024, height: 768 }, timezoneId: 'America/Los_Angeles', locale: 'en-US', reducedMotion: 'reduce', serviceWorkers: 'block' })
  const laptop = await other.newPage()
  await mockSignIn(laptop, account)
  await open(laptop)
  await expect(laptop.getByRole('button', { name: 'Portfolio 0' })).toBeVisible()
  await signIn(laptop)
  await expect(laptop.getByText('2 of 10 buildings')).toBeVisible()
  await expect(laptop.getByRole('button', { name: 'Swipe', exact: true })).toBeVisible()

  // Resetting on the laptop empties the account, and the phone at its next launch.
  await laptop.getByRole('button', { name: 'Reset progress' }).click()
  await laptop.getByRole('button', { name: 'Tap again to remove all matches, on every device' }).click()
  await expect.poll(() => account.epoch).toBe(1)
  await expect(laptop.getByRole('button', { name: 'Portfolio 0' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Portfolio 0' })).toBeVisible()
  expect(account.progress).toBeNull()
  await other.close()
})

test('sharing a match makes a real image', async ({ page }) => {
  // Desktop Chromium has no share sheet, so the image is downloaded: the same canvas and fonts
  // a phone would hand to its share sheet.
  await open(page, { alwaysMatch: true })
  await page.getByRole('button', { name: /^Approve / }).click()
  const match = page.getByRole('dialog', { name: "It's a match" })
  const [download] = await Promise.all([page.waitForEvent('download'), match.getByRole('button', { name: 'Share' }).click()])
  expect(download.suggestedFilename()).toMatch(/^curb-appeal-.+\.png$/)
  const png = readFileSync(await download.path())
  expect(png.subarray(1, 4).toString()).toBe('PNG')
  // Width and height are stored at bytes 16 and 20 of a PNG.
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350])
  await expect(match.getByText('Image saved. Post it in Discord!')).toBeVisible()
})
