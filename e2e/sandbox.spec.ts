import { expect, test } from '@playwright/test'

// The other checks run with service workers switched off by the test browser. Here they are
// left on, so the frame meets the browser's real refusal.
test.use({ serviceWorkers: 'allow' })

// A sandboxed frame has no origin of its own, so the browser refuses it storage, service
// workers and changes to the address. Embedded previews of the game run like this, and a
// browser with site data blocked behaves much the same. The game should simply play, without
// remembering anything.
test('the game plays inside a sandboxed frame, with storage, service workers and address changes all refused', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // No approval matches, so no match screen gets in the way of the steps below.
  await page.addInitScript(() => {
    Math.random = () => 0.999
  })
  // Requests from the frame come from an opaque origin; let the preview server answer them.
  await page.route('**/*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, headers: { ...response.headers(), 'access-control-allow-origin': '*' } })
  })
  await page.setContent(`<body style="margin:0"><iframe title="game" sandbox="allow-scripts" src="${baseURL}" style="border:0;width:390px;height:844px"></iframe></body>`)
  const game = page.frameLocator('iframe')

  // Nothing is remembered, so every visit is a first visit.
  await expect(game.getByRole('heading', { name: 'Swipe right to approve' })).toBeVisible()
  expect(await page.frames()[1].evaluate(() => { try { return typeof localStorage.length } catch { return 'refused' } })).toBe('refused')
  await game.getByRole('button', { name: 'Skip' }).click()

  await game.getByRole('button', { name: /^Deny / }).click()
  await expect(game.getByText(/^Building 2 of \d+ today/)).toBeVisible()
  await game.getByRole('button', { name: /^Undo denying / }).click()
  await expect(game.getByText("Back on top. That was today's undo.", { exact: true })).toBeVisible()
  // Opening a profile tries to put the building in the address, which the frame refuses.
  await game.getByRole('button', { name: 'Full profile' }).click()
  await game.getByRole('button', { name: 'Close profile' }).click()
  await game.getByRole('button', { name: /^Approve / }).click()
  await expect(game.getByText('9 approvals', { exact: true })).toBeVisible()
  await game.getByRole('button', { name: /^Portfolio/ }).click()
  await expect(game.getByRole('heading', { level: 1 })).toBeVisible()

  expect(errors, 'uncaught errors in the page').toEqual([])
})
