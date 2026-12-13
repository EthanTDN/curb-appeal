import { expect, test } from '@playwright/test'

// What Discord, iMessage and Slack read when someone posts the game's link.
test('a posted link gets a title, a description and a picture', async ({ page, request }) => {
  await page.goto('./')
  const og = (name: string) => page.locator(`meta[property="og:${name}"]`).getAttribute('content')

  expect(await og('title')).toBe('Curb Appeal')
  expect(await og('description')).toMatch(/San Diego/)
  // Full addresses: these apps fetch the picture themselves and can't resolve "./og.png".
  expect(await og('url')).toBe('https://curb-appeal.buildsd.org/')
  expect(await og('image')).toBe('https://curb-appeal.buildsd.org/og.png')
  expect(await og('image:alt')).toMatch(/Approved/)
  expect(await page.locator('meta[name="twitter:card"]').getAttribute('content')).toBe('summary_large_image')

  // The picture is really there, is a PNG, and is the size the tags promise.
  const picture = await request.get('./og.png')
  expect(picture.ok()).toBe(true)
  expect(picture.headers()['content-type']).toContain('image/png')
  const bytes = await picture.body()
  expect(bytes.subarray(1, 4).toString('latin1')).toBe('PNG')
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([Number(await og('image:width')), Number(await og('image:height'))])
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1200, 630])
  // Small enough that a chat app fetches it quickly.
  expect(bytes.length).toBeLessThan(300_000)
})
