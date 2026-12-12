import { expect, test } from '@playwright/test'
import { open } from './helpers'

test.use({ serviceWorkers: 'allow' })

test('loads without internet after the first visit', async ({ page, context }) => {
  await open(page)
  await expect(page.getByRole('button', { name: /^Approve / })).toBeVisible()
  // The service worker activates once it has cached the page and everything the page refers to.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))

  // Everything the page loaded, the building list included, must be in the offline cache.
  const missing = await page.evaluate(async () => {
    const loaded = [location.href, ...performance.getEntriesByType('resource').map((r) => r.name)]
    const sameSite = loaded.filter((url) => new URL(url).origin === location.origin && !url.endsWith('/sw.js'))
    const hits = await Promise.all(sameSite.map((url) => caches.match(url)))
    return sameSite.filter((_, i) => !hits[i])
  })
  expect(missing, 'files the page uses that are not in the offline cache').toEqual([])
  const cached = await page.evaluate(async () => (await (await caches.open((await caches.keys())[0])).keys()).map((r) => r.url))
  expect(cached.some((url) => /buildings-[\w-]+\.json$/.test(url)), 'the building list is cached').toBe(true)

  await context.setOffline(true)
  // Prove the network is really gone, for the service worker too: an uncached address fails.
  const reachable = await page.evaluate(() => fetch(`./manifest.webmanifest?fresh=${Math.random()}`).then(() => true, () => false))
  expect(reachable, 'the network should be unreachable').toBe(false)

  await page.reload()
  await expect(page.getByRole('button', { name: /^Approve / })).toBeVisible()
  await expect(page.getByText(/^Building 1 of \d+ today/)).toBeVisible()
})
