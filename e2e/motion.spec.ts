import { expect, test, type Page } from '@playwright/test'
import { open, tab } from './helpers'

// Every other browser check runs with animations off, so a layout that only breaks while
// something is moving slips past them. This one plays the game with animations on.
test.use({ reducedMotion: 'no-preference' })

/**
 * Watches every frame for a box the player could drag sideways: a scrolling area (or the page)
 * whose contents are wider than it is. The neighborhood chips are meant to scroll that way.
 */
async function watchForSidewaysScroll(page: Page) {
  await page.addInitScript(() => {
    const seen = new Set<string>()
    ;(window as unknown as { sideways: Set<string> }).sideways = seen
    const look = () => {
      const page = document.documentElement
      if (page.scrollWidth > page.clientWidth + 1) seen.add('the page')
      for (const el of document.querySelectorAll<HTMLElement>('body *')) {
        if (el.scrollWidth <= el.clientWidth + 1 || el.classList.contains('hood-filter')) continue
        if (['auto', 'scroll'].includes(getComputedStyle(el).overflowX)) seen.add(`${el.tagName.toLowerCase()}.${el.className}`)
      }
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
}

const sideways = (page: Page) => page.evaluate(() => [...(window as unknown as { sideways: Set<string> }).sideways])

test('nothing can be dragged sideways while the game animates', async ({ page }) => {
  await watchForSidewaysScroll(page)
  await open(page, { firstVisit: true, alwaysMatch: true })

  // The intro slides in, and each step swaps in.
  const intro = page.getByRole('dialog')
  await intro.getByRole('button', { name: 'Next' }).click()
  await page.waitForTimeout(400)
  await intro.getByRole('button', { name: 'Skip' }).click()
  await expect(intro).toBeHidden()

  // A match: the stamp comes down, the title pops, paper falls.
  await page.getByRole('button', { name: /^Approve / }).click()
  const match = page.getByRole('dialog', { name: "It's a match" })
  await match.waitFor()
  await page.waitForTimeout(1500)
  expect(await sideways(page), 'during a match').toEqual([])

  // Saying hi: the chat slides up, the building types, and each message pops in.
  await match.getByRole('button', { name: 'Say hi' }).click()
  const chat = page.getByRole('dialog', { name: /^Chat with/ })
  await chat.locator('.reply').first().click()
  await expect(chat.locator('.is-typing')).toBeVisible()
  await expect(chat.locator('.reply')).toHaveCount(3)
  expect(await sideways(page), 'chatting').toEqual([])
  await chat.getByRole('button', { name: 'Close chat' }).click()
  await expect(chat).toBeHidden()

  // A profile slides up; a denied card flies off and the next one steps forward.
  await page.getByRole('button', { name: 'Full profile' }).click()
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: 'Close profile' }).click()
  await page.getByRole('button', { name: /^Deny / }).click()
  await page.waitForTimeout(500)
  expect(await sideways(page), 'opening a profile and denying a card').toEqual([])

  // Pages swap in.
  await tab(page, 'Portfolio').click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.waitForTimeout(400)
  await tab(page, 'You').click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.waitForTimeout(400)
  await tab(page, 'Swipe').click()
  expect(await sideways(page), 'changing pages').toEqual([])

  // The rest of the day's buildings, to the "Closed for today" stamp.
  const done = page.getByRole('heading', { name: "You've seen every building for today" })
  for (let i = 0; i < 12 && !(await done.isVisible()); i++) {
    await page.getByRole('button', { name: /^Approve / }).click()
    await match.getByRole('button', { name: 'Keep swiping' }).click()
    await expect(match).toBeHidden()
  }
  await expect(done).toBeVisible()
  await page.waitForTimeout(900)
  expect(await sideways(page), 'the end of the day').toEqual([])
})
