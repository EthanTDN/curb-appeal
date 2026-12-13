import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import { BUILDING_IDS, MIXED_FEELINGS, PHOTOS, PROFILE, TODAY, asIphone, chatDays, leaderboardReply, matchesWith, mockLeaderboards, mockSignIn, mockTeamStats, offerInstall, open, openWithPhotos, progress, signIn, tab, teamStatsReply } from './helpers'

export interface Screen {
  name: string
  /** Opens the app and gets to the screen, waiting until it is showing. */
  go: (page: Page) => Promise<void>
}

const approve = (page: Page) => page.getByRole('button', { name: /^Approve / })
const SAMPLES = JSON.parse(readFileSync(new URL('../src/test/buildings.json', import.meta.url), 'utf8')) as { name: string }[]
/** The name of the n-th sample building, matched in the saved progress below. */
const matchedName = (n: number) => SAMPLES[n].name
const fortyShown = Array.from({ length: 40 }, (_, i) => `shown-${i}`)
/** The first `n` buildings denied today, the last of them a moment ago: Undo is on offer. */
const afterDenial = (n: number) =>
  progress({
    swipesToday: n,
    seenToday: BUILDING_IDS.slice(0, n),
    totals: { approved: 0, denied: n },
    last: { day: TODAY, id: BUILDING_IDS[n - 1], direction: 'deny', at: `${TODAY}T17:59:00.000Z` },
  })
const outOfApprovals = progress({ swipesToday: 10, seenToday: BUILDING_IDS.slice(0, 10), approvedToday: BUILDING_IDS.slice(0, 10) })
const threeMatches = progress({ matches: matchesWith(BUILDING_IDS.slice(0, 3)), streak: { count: 3, lastDay: TODAY } })

async function openLeaderboards(page: Page) {
  await open(page, { progress: threeMatches })
  await tab(page, 'Leaderboards').click()
}

/** Signed in as a BuildSD team account, on the team stats page. */
async function openTeamStats(page: Page, reply?: (period: string, which: string) => object) {
  await mockSignIn(page)
  await mockTeamStats(page, true, reply)
  await open(page, { progress: threeMatches })
  await signIn(page)
  await page.getByRole('button', { name: 'Team stats' }).click()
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
      await expect(page.getByRole('heading', { name: 'Denying is free' })).toBeVisible()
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
    name: 'deck, right after a denial',
    go: async (page) => {
      await open(page, { progress: afterDenial(4) })
      await expect(page.getByRole('button', { name: /^Undo denying / })).toBeVisible()
    },
  },
  {
    name: 'deck, a building brought back by Undo',
    go: async (page) => {
      await open(page, { progress: afterDenial(4) })
      await page.getByRole('button', { name: /^Undo denying / }).click()
      await expect(page.getByText("Back on top. That was today's undo.", { exact: true })).toBeVisible()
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
    name: 'building profile, how it feels about your answers',
    go: async (page) => {
      // Opened from a link, with a profile it loves two answers of and winces at one.
      await open(page, { profile: MIXED_FEELINGS.profile }, `./?b=${MIXED_FEELINGS.building}`)
      const sheet = page.getByRole('dialog', { name: /profile$/ })
      await expect(sheet.getByText('You’re their type.')).toBeVisible()
      await expect(sheet.getByRole('listitem')).toHaveText([/^Loves your answer about /, /^Loves your answer about /, /^Winces at your answer about /])
      await expect(sheet.getByText('Your profile makes them more likely to approve you back.')).toBeVisible()
    },
  },
  {
    name: 'match',
    go: async (page) => {
      // The day's first card is the building of the day, so this match wears its tag.
      await open(page, { alwaysMatch: true })
      await approve(page).click()
      const match = page.getByRole('dialog', { name: "It's a match" })
      await expect(match).toBeVisible()
      const tag = match.getByText('Building of the day')
      await expect(tag).toBeVisible()
      // A small tab at the foot of the picture, not something that covers it.
      expect((await tag.boundingBox())!.height).toBeLessThan(40)
      expect((await match.locator('.match-art > svg, .match-art > img').first().boundingBox())!.height).toBeGreaterThan(150)
    },
  },
  {
    name: 'match, with a line about your profile',
    go: async (page) => {
      // The second building of the day, so this match is an ordinary one, without the tag.
      await open(page, { alwaysMatch: true, profile: PROFILE })
      await page.getByRole('button', { name: /^Deny / }).click()
      await approve(page).click()
      const match = page.getByRole('dialog', { name: "It's a match" })
      await expect(match).toBeVisible()
      await expect(match.getByText('Building of the day')).toHaveCount(0)
    },
  },
  {
    name: 'chat, just opened',
    go: async (page) => {
      await open(page, { alwaysMatch: true })
      await approve(page).click()
      await page.getByRole('dialog', { name: "It's a match" }).getByRole('button', { name: 'Say hi' }).click()
      await expect(page.getByRole('dialog', { name: /^Chat with/ }).locator('.reply')).toHaveCount(3)
    },
  },
  {
    name: 'chat, part-way through',
    go: async (page) => {
      await open(page, { progress: threeMatches, chats: { [BUILDING_IDS[0]]: { picks: [1, 0], finished: [], read: 1 } } })
      await tab(page, 'Portfolio').click()
      await page.locator('.tile', { hasText: matchedName(0) }).click()
      await page.getByRole('button', { name: 'Continue your chat' }).click()
      await expect(page.getByRole('dialog', { name: /^Chat with/ }).locator('.bubble')).toHaveCount(7)
    },
  },
  {
    name: 'chat, done for today',
    go: async (page) => {
      // Day 1 answered today, with the longest replies: the building writes again tomorrow.
      await open(page, { progress: threeMatches, chats: { [BUILDING_IDS[0]]: chatDays(1, { lastDaysAgo: 0 }) } })
      await tab(page, 'Portfolio').click()
      await page.locator('.tile', { hasText: matchedName(0) }).click()
      await page.getByRole('button', { name: 'See your chat' }).click()
      await expect(page.getByText(/will write again tomorrow/)).toBeVisible()
    },
  },
  {
    name: 'chat, day 4',
    go: async (page) => {
      // Three days in, the fourth day's first message is waiting.
      await open(page, { progress: threeMatches, chats: { [BUILDING_IDS[0]]: chatDays(3) } })
      await tab(page, 'Portfolio').click()
      await page.locator('.tile', { hasText: matchedName(0) }).click()
      await page.getByRole('button', { name: /Read their message/ }).click()
      const chat = page.getByRole('dialog', { name: /^Chat with/ })
      await expect(chat.locator('.chat-day')).toHaveText(['Day 1', 'Day 2', 'Day 3', 'Day 4'])
      await expect(chat.locator('.reply')).toHaveCount(3)
    },
  },
  {
    name: 'chat, the whole week',
    go: async (page) => {
      // The longest chat there is: all seven days answered, with the longest replies.
      await open(page, { progress: threeMatches, chats: { [BUILDING_IDS[0]]: chatDays(7) } })
      await tab(page, 'Portfolio').click()
      await page.locator('.tile', { hasText: matchedName(0) }).click()
      await page.getByRole('button', { name: 'See your chat' }).click()
      await expect(page.getByText(/end of your week/)).toBeVisible()
    },
  },
  {
    name: 'building profile, a match with a message waiting',
    go: async (page) => {
      await open(page, { progress: threeMatches })
      await tab(page, 'Portfolio').click()
      await page.locator('.tile', { hasText: matchedName(0) }).click()
      await expect(page.getByRole('button', { name: /Read their message/ })).toBeVisible()
    },
  },
  {
    name: 'portfolio, empty',
    go: async (page) => {
      await open(page)
      await tab(page, 'Portfolio').click()
      await expect(page.getByText('No matches yet')).toBeVisible()
    },
  },
  {
    name: 'portfolio',
    go: async (page) => {
      await open(page, { progress: threeMatches })
      await tab(page, 'Portfolio').click()
      await expect(page.getByRole('heading', { name: 'Your portfolio' })).toBeVisible()
    },
  },
  {
    name: "portfolio, with one of today's matches",
    go: async (page) => {
      const matches = [...matchesWith(BUILDING_IDS.slice(0, 3)), { id: BUILDING_IDS[3], at: `${TODAY}T17:30:00.000Z` }]
      await open(page, { progress: progress({ matches, streak: { count: 3, lastDay: TODAY } }) })
      await tab(page, 'Portfolio').click()
      await expect(page.locator('.tile-new')).toHaveCount(1)
    },
  },
  {
    name: 'portfolio, one neighborhood',
    go: async (page) => {
      await open(page, { progress: threeMatches })
      await tab(page, 'Portfolio').click()
      await page.getByRole('group', { name: 'Filter by neighborhood' }).getByRole('button').nth(1).click()
      await expect(page.getByRole('region', { name: /^Stats for / })).toBeVisible()
    },
  },
  {
    name: 'portfolio, choosing among many neighborhoods',
    go: async (page) => {
      // All ten sample buildings matched: ten neighborhoods, two more than fit the row.
      await open(page, { progress: progress({ matches: matchesWith(BUILDING_IDS) }) })
      await tab(page, 'Portfolio').click()
      await page.getByRole('group', { name: 'Filter by neighborhood' }).getByRole('button', { name: /^More/ }).click()
      await expect(page.getByRole('dialog', { name: 'Choose a neighborhood' })).toBeVisible()
    },
  },
  {
    name: 'you, before making a profile',
    go: async (page) => {
      await mockSignIn(page)
      await open(page, { progress: threeMatches })
      await tab(page, 'You').click()
      await expect(page.getByRole('heading', { name: 'You', exact: true })).toBeVisible()
    },
  },
  {
    name: 'your profile, editor',
    go: async (page) => {
      await open(page)
      await tab(page, 'You').click()
      await page.getByRole('button', { name: 'Make your profile' }).click()
      await expect(page.getByRole('heading', { name: /Make your dating profile/ })).toBeVisible()
    },
  },
  {
    name: 'you, with a profile',
    go: async (page) => {
      await open(page, { profile: PROFILE })
      await tab(page, 'You').click()
      await expect(page.getByRole('heading', { name: 'Sam' })).toBeVisible()
      await expect(page.locator('.setting-row', { hasText: 'Share Curb Appeal' }).getByRole('button', { name: 'Share' })).toBeVisible()
    },
  },
  {
    // The biggest numbers a long-time player could have, so the boxes are checked at their widest.
    name: 'you, with your numbers',
    go: async (page) => {
      await open(page, {
        profile: PROFILE,
        progress: progress({
          matches: matchesWith(BUILDING_IDS.slice(0, 7)),
          totals: { approved: 3650, denied: 10950 },
          streak: { count: 2, lastDay: TODAY, best: 365 },
        }),
      })
      await tab(page, 'You').click()
      const numbers = page.getByRole('region', { name: 'Your numbers' })
      await expect(numbers.getByText('10,950')).toBeVisible()
      await expect(numbers.getByText('Buildings approve you back less than 1% of the time.')).toBeVisible()
      await numbers.scrollIntoViewIfNeeded()
    },
  },
  {
    name: 'you, with the offer to install',
    go: async (page) => {
      await open(page, { profile: PROFILE })
      await offerInstall(page)
      await tab(page, 'You').click()
      await expect(page.getByRole('button', { name: 'Install' })).toBeVisible()
    },
  },
  {
    name: 'you, with the steps to install on an iPhone',
    go: async (page) => {
      await asIphone(page)
      await open(page, { profile: PROFILE })
      await tab(page, 'You').click()
      await expect(page.getByText('Install Curb Appeal')).toBeVisible()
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
    name: 'out of approvals, with the tip to install',
    go: async (page) => {
      await open(page, { progress: outOfApprovals })
      await offerInstall(page)
      await expect(page.getByRole('complementary', { name: 'Install Curb Appeal' }).getByRole('button', { name: 'Install' })).toBeVisible()
    },
  },
  {
    name: 'out of approvals, with the tip to install on an iPhone',
    go: async (page) => {
      await asIphone(page)
      await open(page, { progress: outOfApprovals })
      await expect(page.getByRole('complementary', { name: 'Install Curb Appeal' })).toContainText('In Safari, tap')
    },
  },
  {
    name: 'out of approvals, after a good day',
    go: async (page) => {
      // Seven matches made this morning (two more than get a picture), on a long streak.
      const matches = BUILDING_IDS.slice(0, 7).map((id) => ({ id, at: `${TODAY}T17:30:00.000Z` }))
      await open(page, {
        progress: progress({ swipesToday: 10, seenToday: BUILDING_IDS.slice(0, 10), approvedToday: BUILDING_IDS.slice(0, 10), matches, totals: { approved: 10, denied: 0 }, streak: { count: 128, lastDay: TODAY } }),
      })
      await expect(page.getByRole('list', { name: "Today's matches" }).getByRole('button')).toHaveCount(5)
      await expect(page.getByText('128-day streak.')).toBeVisible()
    },
  },
  {
    name: 'out of approvals, on the day a streak reaches a week',
    go: async (page) => {
      await open(page, {
        progress: progress({ swipesToday: 10, seenToday: BUILDING_IDS.slice(0, 10), approvedToday: BUILDING_IDS.slice(0, 10), totals: { approved: 10, denied: 0 }, streak: { count: 7, lastDay: TODAY } }),
      })
      await expect(page.getByText('7 days in a row: a full week.')).toBeVisible()
      await expect(page.getByText('Swipe tomorrow to make it 8.')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Share your 7-day streak' })).toBeVisible()
    },
  },
  {
    name: 'seen every building, with the last denial still undoable',
    go: async (page) => {
      await open(page, { progress: afterDenial(BUILDING_IDS.length) })
      await expect(page.getByRole('heading', { name: "You've seen every building for today" })).toBeVisible()
      await expect(page.getByRole('button', { name: /^Undo denying / })).toBeVisible()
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
      // The three buildings already matched wear the mark; the other seven don't.
      await expect(page.getByText('In your portfolio')).toHaveCount(3)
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
    name: 'sign-in sheet',
    go: async (page) => {
      await mockSignIn(page)
      await open(page, { progress: threeMatches })
      await tab(page, 'You').click()
      await page.getByRole('button', { name: 'Sign in' }).click()
      const sheet = page.getByRole('dialog', { name: 'BuildSD account' })
      await sheet.getByLabel('Email').fill('pat@example.com')
      await sheet.getByLabel('Password').fill('not-the-password')
      await sheet.getByRole('button', { name: 'Sign in' }).click()
      await expect(sheet.getByRole('alert')).toHaveText(/don’t match a BuildSD account/)
    },
  },
  {
    name: 'account sheet, signed in',
    go: async (page) => {
      await mockSignIn(page)
      await mockTeamStats(page, false)
      await open(page, { progress: threeMatches })
      await signIn(page)
      await page.getByRole('button', { name: 'Account' }).click()
      await expect(page.getByRole('dialog', { name: 'BuildSD account' }).getByText(/^Signed in as/)).toBeVisible()
    },
  },
  {
    name: 'you, signed in',
    go: async (page) => {
      await mockSignIn(page)
      await mockTeamStats(page, false)
      await open(page, { progress: threeMatches, profile: PROFILE })
      await signIn(page)
      await expect(page.getByText(/^Signed in as/)).toBeVisible()
      await expect(page.getByRole('button', { name: 'Team stats' })).toHaveCount(0)
    },
  },
  {
    name: 'you, signed in to a team account',
    go: async (page) => {
      await mockSignIn(page)
      await mockTeamStats(page, true)
      await open(page, { progress: threeMatches })
      await signIn(page)
      await expect(page.getByRole('button', { name: 'Team stats' })).toBeVisible()
    },
  },
  {
    name: 'portfolio, signed in',
    go: async (page) => {
      await mockSignIn(page)
      await mockTeamStats(page, false)
      await open(page, { progress: threeMatches })
      await signIn(page)
      await tab(page, 'Portfolio').click()
      await expect(page.getByText(/Saved to your BuildSD account/)).toBeVisible()
    },
  },
  {
    name: 'team stats',
    go: async (page) => {
      await openTeamStats(page)
      await expect(page.getByRole('heading', { name: 'By day' })).toBeVisible()
    },
  },
  {
    name: 'team stats, all time',
    go: async (page) => {
      await openTeamStats(page)
      await page.getByRole('button', { name: 'All time' }).click()
      await page.getByRole('button', { name: 'Most denied' }).click()
      await page.getByRole('button', { name: /^Show all \d+ days$/ }).click()
      await expect(page.getByText('The by-day table covers the last 90 days.')).toBeVisible()
    },
  },
  {
    name: 'team stats, no swipes yet',
    go: async (page) => {
      await openTeamStats(page, (period, which) => ({ ...teamStatsReply(period, which), buildings: [], days: [] }))
      await expect(page.getByRole('heading', { name: 'No swipes yet this week' })).toBeVisible()
    },
  },
  {
    name: 'a page failed to load',
    go: async (page) => {
      await page.route(/assets\/YouPage-[\w-]+\.js$/, (route) => route.abort())
      await open(page)
      await tab(page, 'You').click()
      await expect(page.getByRole('heading', { name: "Couldn't load this page" })).toBeVisible()
    },
  },
  {
    name: 'a screen failed to draw',
    go: async (page) => {
      await open(page, { progress: threeMatches })
      // Stands in for a bug: numbers on the cards and in the portfolio's totals are written with
      // toLocaleString, so breaking that makes the next screen fail while React draws it. That
      // is the portfolio, unless the deck happens to redraw first; then the tab is already gone.
      await page.evaluate(() => {
        Number.prototype.toLocaleString = () => {
          throw new Error('made to fail by the browser check')
        }
      })
      await tab(page, 'Portfolio').click({ timeout: 2000 }).catch(() => {})
      await expect(page.getByRole('heading', { name: 'Something broke' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Reload the game' })).toBeVisible()
    },
  },
  {
    name: 'deck, a building with a photo',
    go: async (page) => {
      await openWithPhotos(page)
      await expect(page.locator('.slot-top .card-photo img')).toBeVisible()
    },
  },
  {
    name: 'building profile, with photos',
    go: async (page) => {
      await openWithPhotos(page)
      await page.getByRole('button', { name: 'Full profile' }).click()
      await expect(page.getByRole('dialog').getByRole('img', { name: 'A pale tower under a blue sky' })).toBeVisible()
    },
  },
  {
    name: 'match, with a photo',
    go: async (page) => {
      await openWithPhotos(page, { alwaysMatch: true })
      await approve(page).click()
      await expect(page.getByRole('dialog', { name: "It's a match" }).locator('.match-art img')).toBeVisible()
    },
  },
  {
    name: 'portfolio, with photos and one that failed to load',
    go: async (page) => {
      await openWithPhotos(page, { progress: progress({ matches: matchesWith([...PHOTOS.loads, PHOTOS.missing]) }) })
      await tab(page, 'Portfolio').click()
      await expect(page.locator('.tile img')).toHaveCount(2)
      await expect(page.locator('.tile svg.tile-art')).toHaveCount(1)
    },
  },
  {
    name: "the first screen, before the game's code arrives",
    go: async (page) => {
      // The script never arrives, so index.html's own screen stays up.
      await page.route(/\/assets\/index-[\w-]+\.js$/, (route) => route.abort())
      await open(page)
      await expect(page.locator('#root .boot').getByRole('status')).toHaveText('Loading buildings…')
      await expect(page.locator('.wordmark')).toHaveText('Curb Appeal')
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
