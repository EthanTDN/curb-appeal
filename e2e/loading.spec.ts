import { expect, test } from '@playwright/test'
import { open } from './helpers'

// What a first visit downloads before the first card can be swiped.
test('the first screen loads only the fonts it draws with', async ({ page }) => {
  const fonts: string[] = []
  page.on('request', (request) => {
    const file = new URL(request.url()).pathname.split('/').pop() ?? ''
    if (file.endsWith('.woff2') || file.endsWith('.woff')) fonts.push(file.replace(/-[\w-]{8}\.woff2$/, ''))
  })
  await open(page)
  await expect(page.getByRole('button', { name: /^Approve / })).toBeVisible()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))

  // Display, three weights of text, and the condensed face the (still invisible) stamps use.
  expect([...new Set(fonts)].sort()).toEqual([
    'barlow-condensed-latin-700-normal',
    'barlow-latin-400-normal',
    'barlow-latin-600-normal',
    'barlow-latin-700-normal',
    'orelega-one-latin-400-normal',
  ])
  // The four the page can't do without are preloaded, so they start downloading with the script.
  const preloaded = await page.locator('link[rel="preload"][as="font"]').evaluateAll((links) => links.map((l) => (l as HTMLLinkElement).href.split('/').pop()))
  expect(preloaded).toHaveLength(4)
  expect(preloaded.join(' ')).not.toContain('condensed')
})
