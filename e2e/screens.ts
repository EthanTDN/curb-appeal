import { expect, type Page } from '@playwright/test'
import { BUILDING_IDS, PROFILE, TODAY, leaderboardReply, matchesWith, mockLeaderboards, open, progress } from './helpers'

export interface Screen {
  name: string
  /** Opens the app and gets to the screen, waiting until it is showing. */
  go: (page: Page) => Promise<void>
}

const approve = (page: Page) => page.getByRole('button', { name: /^Approve / })
const fortyShown = Array.from({ length: 40 }, (_, i) => `shown-${i}`)
const threeMatches = progress({ matches: matchesWith(BUILDING_IDS.slice(0, 3)), streak: { count: 3, lastDay: TODAY } })

async function openLeaderboards(page: Page) {
  await open(page, { progress: threeMatches })
  await page.getByRole('button', { name: /^Portfolio/ }).click()
  await page.getByRole('button', { name: 'Leaderboards' }).click()
}

/** Every main screen of the game. The layout and accessibility checks both walk this list. */
export const SCREENS: Screen[] = [
  {
    name: 'intro, step 1',
    go: async (page) => {
      await open(page, { firstVisit: true })
      await expect(page.getByRole('heading', { name: 'Swipe right to approve' })).toBeVisible()
    },
  },
  {
    name: 'intro, step 2',
    go: async (page) => {
      await open(page, { firstVisit: true })
      await page.getByRole('button', { name: 'Next' }).click()
      await expect(page.getByRole('heading', { name: 'It has to approve you back' })).toBeVisible()
    },
  },
  {
    name: 'intro, step 3',
    go: async (page) => {
      await open(page, { firstVisit: true })
      await page.getByRole('button', { name: 'Next' }).click()
      await page.getByRole('button', { name: 'Next' }).click()
      await expect(page.getByRole('heading', { name: /approvals a day/ })).toBeVisible()
    },
  },
  {
    name: 'deck',
    go: async (page) => {
      await open(page)
      await expect(approve(page)).toBeVisible()
    },
  },
  {
    name: 'deck, part-way through the day',
    go: async (page) => {
      await open(page, {
        progress: progress({ swipesToday: 4, seenToday: BUILDING_IDS.slice(0, 4), approvedToday: BUILDING_IDS.slice(0, 1), streak: { count: 12, lastDay: TODAY } }),
        profile: PROFILE,
      })
      await expect(page.getByText(/^Building 5 of \d+ today/)).toBeVisible()
    },
  },
  {
    name: 'building profile',
    go: async (page) => {
      await open(page)
      await page.getByRole('button', { name: 'Full profile' }).click()
      await expect(page.getByRole('button', { name: 'Close profile' })).toBeVisible()
    },
  },
  {
    name: 'match',
    go: async (page) => {
      await open(page, { alwaysMatch: true })
      await approve(page).click()
      await expect(page.getByRole('dialog', { name: "It's a match" })).toBeVisible()
    },
  },
  {
    name: 'match, with a line about your profile',
    go: async (page) => {
      await open(page, { alwaysMatch: true, profile: PROFILE })
      await approve(page).click()
      await expect(page.getByRole('dialog', { name: "It's a match" })).toBeVisible()
    },
  },
  {
    name: 'portfolio, empty',
    go: async (page) => {
      await open(page)
      await page.getByRole('button', { name: /^Portfolio/ }).click()
      await expect(page.getByText('No matches yet')).toBeVisible()
    },
  },
  {
    name: 'portfolio',
    go: async (page) => {
      await open(page, { progress: threeMatches })
      await page.getByRole('button', { name: /^Portfolio/ }).click()
      await expect(page.getByRole('heading', { name: 'Your portfolio' })).toBeVisible()
    },
  },
  {
    name: 'portfolio, one neighborhood',
    go: async (page) => {
      await open(page, { progress: threeMatches })
      await page.getByRole('button', { name: /^Portfolio/ }).click()
      await page.getByRole('group', { name: 'Filter by neighborhood' }).getByRole('button').nth(1).click()
      await expect(page.getByRole('region', { name: /^Stats for / })).toBeVisible()
    },
  },
  {
    name: 'your profile, editor',
    go: async (page) => {
      await open(page)
      await page.getByRole('button', { name: 'Make your profile' }).click()
      await expect(page.getByRole('heading', { name: /Make your dating profile/ })).toBeVisible()
    },
  },
  {
    name: 'your profile, saved',
    go: async (page) => {
      await open(page, { profile: PROFILE })
      await page.getByRole('button', { name: 'Your profile' }).click()
      await expect(page.getByRole('heading', { name: 'Sam' })).toBeVisible()
    },
  },
  {
    name: 'out of approvals',
    go: async (page) => {
      await open(page, { progress: progress({ swipesToday: 10, seenToday: BUILDING_IDS.slice(0, 10), approvedToday: BUILDING_IDS.slice(0, 10) }) })
      await expect(page.getByRole('heading', { name: "That's all your approvals for today" })).toBeVisible()
    },
  },
  {
    name: "seen today's buildings",
    go: async (page) => {
      await open(page, { progress: progress({ swipesToday: 40, seenToday: fortyShown, approvedToday: fortyShown.slice(0, 1) }) })
      await expect(page.getByRole('heading', { name: /^You've seen today's \d+ buildings$/ })).toBeVisible()
    },
  },
  {
    name: 'leaderboards',
    go: async (page) => {
      await mockLeaderboards(page)
      await openLeaderboards(page)
      await expect(page.getByRole('heading', { name: 'Building types' })).toBeVisible()
    },
  },
  {
    name: 'leaderboards, last month',
    go: async (page) => {
      await mockLeaderboards(page)
      await openLeaderboards(page)
      await page.getByRole('button', { name: 'Month' }).click()
      await page.getByRole('button', { name: 'See last month' }).click()
      await expect(page.getByText('November 2026')).toBeVisible()
    },
  },
  {
    name: 'leaderboards, not enough swipes yet',
    go: async (page) => {
      await mockLeaderboards(page, (period, which) => ({ ...leaderboardReply(period, which), buildings: [], neighborhoods: [], landUses: [] }))
      await openLeaderboards(page)
      await expect(page.getByRole('heading', { name: 'Not enough swipes yet' })).toBeVisible()
    },
  },
  {
    name: 'leaderboards failed to load',
    go: async (page) => {
      await page.route('**/api/leaderboard*', (route) => route.abort())
      await openLeaderboards(page)
      await expect(page.getByRole('heading', { name: "Couldn't load the leaderboards" })).toBeVisible()
    },
  },
  {
    name: 'building list failed to load',
    go: async (page) => {
      await page.route(/buildings-[\w-]+\.json$/, (route) => route.abort())
      await open(page)
      await expect(page.getByRole('heading', { name: "Couldn't load the buildings" })).toBeVisible()
    },
  },
]
