import { expect, test } from '@playwright/test'
import { open } from './helpers'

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
