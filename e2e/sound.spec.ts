import { expect, test, type Page } from '@playwright/test'
import { open } from './helpers'

// Nobody can listen to a test run, so these render the game's sounds with the browser's real
// audio engine into a buffer and measure it: loud enough to hear, never clipping, and over
// quickly.
const SECONDS = 2

/** Swaps the page's audio output for an offline one that renders into a buffer. */
async function recordAudio(page: Page) {
  await page.addInitScript((seconds) => {
    const w = window as unknown as { AudioContext: unknown; recording?: OfflineAudioContext }
    w.AudioContext = function () {
      w.recording = new OfflineAudioContext(1, 44100 * seconds, 44100)
      return w.recording
    }
  }, SECONDS)
}

/** Renders what was scheduled and measures it. */
async function measure(page: Page) {
  return page.evaluate(async () => {
    const ctx = (window as unknown as { recording?: OfflineAudioContext }).recording
    if (!ctx) return null
    const data = (await ctx.startRendering()).getChannelData(0)
    const peak = (from: number, to: number) => {
      let max = 0
      for (let i = Math.floor(from * 44100); i < Math.min(data.length, Math.floor(to * 44100)); i++) max = Math.max(max, Math.abs(data[i]))
      return max
    }
    return { start: peak(0, 0.3), middle: peak(0.3, 1), tail: peak(1.2, 2) }
  })
}

test('a denial is a short stamp you can hear', async ({ page }) => {
  await recordAudio(page)
  await open(page)
  await page.getByRole('button', { name: /^Deny / }).click()
  const heard = await measure(page)
  expect(heard, 'the audio system was used').not.toBeNull()
  expect(heard!.start).toBeGreaterThan(0.05)
  expect(heard!.start).toBeLessThan(0.7)
  expect(heard!.middle, 'over within a third of a second').toBeLessThan(0.01)
})

test('a match plays the stamp and the fanfare together without clipping', async ({ page }) => {
  await recordAudio(page)
  await open(page, { alwaysMatch: true })
  await page.getByRole('button', { name: /^Approve / }).click()
  await expect(page.getByRole('dialog', { name: "It's a match" })).toBeVisible()
  const heard = await measure(page)
  expect(heard!.start).toBeGreaterThan(0.05)
  expect(heard!.start).toBeLessThan(0.7)
  expect(heard!.middle, 'the fanfare carries on after the stamp').toBeGreaterThan(0.02)
  expect(heard!.middle).toBeLessThan(0.7)
  expect(heard!.tail, 'silent again soon after').toBeLessThan(0.005)
})

test('sound stays off once it is switched off', async ({ page }) => {
  await recordAudio(page)
  await open(page)
  await page.getByRole('button', { name: 'Make your profile' }).click()
  const toggle = page.getByRole('switch', { name: /Sound effects/ })
  await expect(toggle).toBeChecked()
  await toggle.click()
  await expect(toggle).not.toBeChecked()

  await page.reload()
  await page.getByRole('button', { name: /^Deny / }).click()
  expect(await measure(page), 'no audio system is started while sound is off').toBeNull()
  await page.getByRole('button', { name: 'Make your profile' }).click()
  await expect(page.getByRole('switch', { name: /Sound effects/ })).not.toBeChecked()
})
