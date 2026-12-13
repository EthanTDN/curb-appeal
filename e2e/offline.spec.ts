import { expect, test } from '@playwright/test'
import { open, tab } from './helpers'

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
  // A second try at a file asks for it under a fresh address (src/retryImport.ts); the stored
  // file answers that too.
  const stored = cached.find((url) => /\/assets\/[\w-]+\.js$/.test(url))
  expect(stored, 'a script in the offline cache').toBeTruthy()
  const retried = await page.evaluate((file) => fetch(`${file}?retry=1`).then((res) => res.ok, () => false), stored!)
  expect(retried, 'a fresh address for a stored file is answered offline').toBe(true)

  await page.reload()
  await expect(page.getByRole('button', { name: /^Approve / })).toBeVisible()
  await expect(page.getByText(/^Building 1 of \d+ today/)).toBeVisible()

  // So do the sheets that open over the deck, a building's full profile among them.
  await page.getByRole('button', { name: 'Full profile' }).click()
  await expect(page.getByRole('dialog', { name: /profile$/ })).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()

  // The pages behind the tabs load on demand, so they have to be in the offline cache too.
  await tab(page, 'Portfolio').click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await tab(page, 'You').click()
  await expect(page.getByRole('heading', { name: 'You', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: "Couldn't load this page" })).toHaveCount(0)
})

test('code that loads on demand still works without internet', async ({ page, context }) => {
  // The image-drawing code isn't part of the main script; it is fetched the first time someone
  // shares. It has to be in the offline cache from the start, or sharing would fail offline.
  await open(page, { alwaysMatch: true })
  await expect(page.getByRole('button', { name: /^Approve / })).toBeVisible()
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  const loadedBefore = await page.evaluate(() => performance.getEntriesByType('resource').some((r) => /shareCard-[\w-]+\.js$/.test(r.name)))
  expect(loadedBefore, 'the image code has not been fetched yet').toBe(false)

  await context.setOffline(true)
  await page.getByRole('button', { name: /^Approve / }).click()
  const match = page.getByRole('dialog', { name: "It's a match" })
  const [download] = await Promise.all([page.waitForEvent('download'), match.getByRole('button', { name: 'Share' }).click()])
  expect(download.suggestedFilename()).toMatch(/^curb-appeal-.+\.png$/)
  await expect(match.getByText('Image saved. Post it in Discord!')).toBeVisible()
})

test('files left over from an older version are cleared out of the offline cache', async ({ page }) => {
  // Before the service worker first runs, plant what an earlier deploy would have left behind:
  // a script and a building list under assets/ that this build doesn't have, plus something
  // outside assets/ that must be left alone.
  await page.addInitScript(async () => {
    if (sessionStorage.getItem('planted')) return
    sessionStorage.setItem('planted', '1')
    const cache = await caches.open('curb-appeal-v1')
    await cache.put(new URL('./assets/index-OLDVERSION.js', location.href).href, new Response('old script'))
    await cache.put(new URL('./assets/buildings-OLDVERSION.json', location.href).href, new Response('[]'))
    await cache.put(new URL('./notes-from-an-older-version.txt', location.href).href, new Response('kept'))
  })
  await open(page)
  await expect(page.getByRole('button', { name: /^Approve / })).toBeVisible()
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))

  const cached = () => page.evaluate(async () => (await (await caches.open('curb-appeal-v1')).keys()).map((r) => new URL(r.url).pathname))
  // Activation deletes the old files; wait for it rather than guess when it has finished.
  await expect.poll(async () => (await cached()).filter((path) => path.includes('OLDVERSION'))).toEqual([])
  const now = await cached()
  expect(now, 'only built files under assets/ are cleared').toContain('/notes-from-an-older-version.txt')
  expect(now.some((path) => /^\/assets\/index-[\w-]+\.js$/.test(path)), "this version's script is cached").toBe(true)
  expect(now.some((path) => /^\/assets\/buildings-[\w-]+\.json$/.test(path)), "this version's building list is cached").toBe(true)
  // Sign-in is only cached once a player uses it.
  expect(now.filter((path) => path.includes('firebase'))).toEqual([])
})
