import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'

/** Every check runs at this moment, so the day's shuffle and "today" never change under a test. */
export const NOW = new Date('2026-12-12T10:00:00-08:00')
export const TODAY = '2026-12-12'
export const YESTERDAY = '2026-12-11'

export const BUILDING_IDS = (
  JSON.parse(readFileSync(new URL('../src/data/buildings.json', import.meta.url), 'utf8')) as { id: string }[]
).map((b) => b.id)

const KEYS = { progress: 'curb-appeal:v1', profile: 'curb-appeal:profile', intro: 'curb-appeal:intro-seen' }

/** Saved progress for today, as the app stores it. */
export function progress(extra: Record<string, unknown> = {}) {
  return { version: 1, day: TODAY, swipesToday: 0, seenToday: [], approvedToday: [], matches: [], totals: { approved: 0, denied: 0 }, ...extra }
}

export const matchesWith = (ids: string[]) => ids.map((id) => ({ id, at: '2026-12-10T18:00:00.000Z' }))

export const PROFILE = {
  version: 1,
  name: 'Sam',
  avatar: 'sun',
  answers: [
    { prompt: 'dealbreaker', answer: 'all-beige' },
    { prompt: 'love-language', answer: 'retail' },
    { prompt: 'perfect-sunday', answer: 'crane-watching' },
  ],
  lookingFor: { types: ['residential'], heights: ['high'], stages: [], extras: ['low-parking'] },
}

export interface Start {
  /** Saved progress; none means a player who hasn't swiped yet. */
  progress?: object
  profile?: object
  /** Show the first-visit intro. */
  firstVisit?: boolean
  /** Every approval matches. */
  alwaysMatch?: boolean
}

/**
 * Opens the app with the clock fixed and the given saved data. The data is written once per
 * tab, so a reload keeps whatever the app has saved since.
 */
export async function open(page: Page, start: Start = {}) {
  const items: Record<string, string> = {}
  if (!start.firstVisit) items[KEYS.intro] = '1'
  if (start.progress) items[KEYS.progress] = JSON.stringify(start.progress)
  if (start.profile) items[KEYS.profile] = JSON.stringify(start.profile)
  await page.clock.setFixedTime(NOW)
  await page.addInitScript(
    ({ items, alwaysMatch }) => {
      if (alwaysMatch) Math.random = () => 0
      if (sessionStorage.getItem('e2e-seeded')) return
      sessionStorage.setItem('e2e-seeded', '1')
      for (const [key, value] of Object.entries(items)) localStorage.setItem(key, value)
    },
    { items, alwaysMatch: !!start.alwaysMatch },
  )
  await page.goto('./')
}

const BUILDINGS = JSON.parse(readFileSync(new URL('../src/data/buildings.json', import.meta.url), 'utf8')) as { id: string; neighborhood: string }[]

/** A made-up reply from GET /api/leaderboard with every list full and four-digit counts. */
export function leaderboardReply(period = 'week', which = 'current') {
  const ranges: Record<string, [string | null, string]> = {
    'week:current': ['2026-12-07', '2026-12-13'],
    'week:previous': ['2026-11-30', '2026-12-06'],
    'month:current': ['2026-12-01', '2026-12-31'],
    'month:previous': ['2026-11-01', '2026-11-30'],
    'all:current': [null, TODAY],
  }
  const [from, to] = ranges[`${period}:${which}`] ?? ranges['week:current']
  return {
    period,
    which,
    from,
    to,
    updated: NOW.toISOString(),
    minSwipes: 20,
    buildings: BUILDINGS.slice(0, 10).map((b, i) => ({ building: b.id, approvals: 1412 - i * 137, score: 0.5 - i * 0.03 })),
    neighborhoods: [...new Set(BUILDINGS.map((b) => b.neighborhood))].slice(0, 5).map((n, i) => ({ neighborhood: n, approvals: 2201 - i * 310, score: 0.4 - i * 0.02 })),
    landUses: ['mixed-use', 'residential', 'park', 'civic', 'commercial'].map((u, i) => ({ landUse: u, approvals: 4300 - i * 810, score: 0.4 - i * 0.03 })),
  }
}

/**
 * Answers the app's leaderboard requests. The checks run against the built site alone, with no
 * API behind it, so without this the leaderboards page shows its "couldn't load" state.
 */
export async function mockLeaderboards(page: Page, reply: (period: string, which: string) => object = leaderboardReply) {
  await page.route('**/api/leaderboard*', (route) => {
    const q = new URL(route.request().url()).searchParams
    return route.fulfill({ json: reply(q.get('period') ?? 'week', q.get('which') ?? 'current') })
  })
}

/**
 * Fails if the page scrolls sideways, if the top bar's contents don't fit inside the bar, or if
 * the parts of the bar that must always show (the approvals count and the streak length) are cut off.
 */
export async function expectFitsWidth(page: Page, what: string) {
  const m = await page.evaluate(() => {
    const bar = document.querySelector('.topbar')
    const clipped = [...document.querySelectorAll('.status-main')].filter((el) => {
      const part = el.getBoundingClientRect()
      const line = el.parentElement!.getBoundingClientRect()
      return part.left < line.left - 0.5 || part.right > line.right + 0.5 || part.bottom > line.bottom + 0.5
    })
    return {
      view: window.innerWidth,
      page: document.documentElement.scrollWidth,
      barOverflow: bar ? bar.scrollWidth - bar.clientWidth : 0,
      clipped: clipped.map((el) => el.textContent),
    }
  })
  expect(m.page, `${what}: the page is wider than the ${m.view}px screen`).toBeLessThanOrEqual(m.view)
  expect(m.barOverflow, `${what}: the top bar's contents are wider than the bar at ${m.view}px`).toBeLessThanOrEqual(0)
  expect(m.clipped, `${what}: cut off in the top bar at ${m.view}px`).toEqual([])
}
