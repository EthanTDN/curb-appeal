import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import { createSharePage, type SharedBuilding } from '../worker/sharePage'

/** Every check runs at this moment, so the day's shuffle and "today" never change under a test. */
export const NOW = new Date('2026-12-12T10:00:00-08:00')
export const TODAY = '2026-12-12'
export const YESTERDAY = '2026-12-11'

// The browser checks play a fixed list of made-up buildings (src/test/buildings.json), which the
// build swaps in for the real list when FIXTURE_BUILDINGS is set (see vite.config.ts).
export const BUILDING_IDS = (
  JSON.parse(readFileSync(new URL('../src/test/buildings.json', import.meta.url), 'utf8')) as { id: string }[]
).map((b) => b.id)

const KEYS = { progress: 'curb-appeal:v1', profile: 'curb-appeal:profile', intro: 'curb-appeal:intro-seen', chats: 'curb-appeal:chats' }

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

/**
 * A sample building with mixed feelings about a profile (src/data/tastes.ts): The Stand-In (mixed-use,
 * 12 stories, under construction, a parking space per home) loves the answers about bike lanes and
 * crane watching, winces at the one about parking podiums, and is just what the profile is looking for.
 */
export const MIXED_FEELINGS = {
  building: 'the-stand-in',
  profile: {
    ...PROFILE,
    answers: [
      { prompt: 'dealbreaker', answer: 'parking-podium' },
      { prompt: 'love-language', answer: 'bike-lanes' },
      { prompt: 'perfect-sunday', answer: 'crane-watching' },
    ],
    lookingFor: { types: ['mixed-use'], heights: ['high'], stages: [], extras: [] },
  },
}

/**
 * A saved chat with `days` whole days answered, all with reply `choice` (2 gives the longest
 * replies), the last of them finished `lastDaysAgo` days before TODAY. Then `extra` more rounds of
 * the next day.
 */
export function chatDays(days: number, { choice = 2, lastDaysAgo = 1, extra = 0 } = {}) {
  const finished = Array.from({ length: days }, (_, d) => new Date(Date.UTC(2026, 11, 12 - lastDaysAgo - (days - 1 - d))).toISOString().slice(0, 10))
  return { picks: Array(days * 3 + extra).fill(choice), finished, read: days + (extra > 0 ? 1 : 0) }
}

export interface Start {
  /** Saved progress; none means a player who hasn't swiped yet. */
  progress?: object
  profile?: object
  /** Chats with matches, per building id (src/game/chatLog.ts); see `chatDays`. */
  chats?: Record<string, object>
  /** Show the first-visit intro. */
  firstVisit?: boolean
  /** Every approval matches. */
  alwaysMatch?: boolean
}

/**
 * Opens the app with the clock fixed and the given saved data. The data is written once per
 * tab, so a reload keeps whatever the app has saved since. `path` is for links into the game,
 * like "./?b=<building id>".
 */
export async function open(page: Page, start: Start = {}, path = './') {
  const items: Record<string, string> = {}
  if (!start.firstVisit) items[KEYS.intro] = '1'
  if (start.progress) items[KEYS.progress] = JSON.stringify(start.progress)
  if (start.profile) items[KEYS.profile] = JSON.stringify(start.profile)
  if (start.chats) items[KEYS.chats] = JSON.stringify(start.chats)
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
  await page.goto(path)
}

/** Sample buildings given photos by `openWithPhotos`: two that load, and one whose only photo is missing. */
export const PHOTOS = { loads: ['sample-point', 'jacaranda-flats'], missing: 'lorem-lofts' }

/**
 * Like `open`, but some buildings have photos, as real ones will. Sample Point (first in the
 * deck on the checks' fixed day) has one that loads and one that doesn't; Lorem Lofts' only
 * photo is missing, so the app has to fall back to its illustration.
 */
export async function openWithPhotos(page: Page, start: Start = {}, holdPhotosMs = 0) {
  const photo = (file: string, alt: string) => ({ src: `photos/${file}`, alt, credit: 'Made up for the checks' })
  await page.route(/buildings-[\w-]+\.json$/, async (route) => {
    const list = (await (await route.fetch()).json()) as { id: string; photos: object[] }[]
    for (const b of list) {
      if (b.id === 'sample-point') b.photos = [photo('e2e-tower.jpg', 'A pale tower under a blue sky'), photo('e2e-missing.jpg', 'A photo that is not there')]
      if (b.id === 'jacaranda-flats') b.photos = [photo('e2e-flats.jpg', 'A six-story building on a corner')]
      if (b.id === PHOTOS.missing) b.photos = [photo('e2e-missing.jpg', 'A photo that is not there')]
    }
    await route.fulfill({ json: list })
  })
  await page.route(/photos\/e2e-(tower|flats)\.jpg$/, async (route) => {
    // A slow connection: the photos take this long to arrive.
    if (holdPhotosMs) await new Promise((r) => setTimeout(r, holdPhotosMs))
    await route.fulfill({ path: new URL('./fixtures/photo.jpg', import.meta.url).pathname, contentType: 'image/jpeg' })
  })
  await page.route(/photos\/e2e-missing\.jpg$/, (route) => route.fulfill({ status: 404, body: 'not found' }))
  await open(page, start)
}

const BUILDINGS = JSON.parse(readFileSync(new URL('../src/test/buildings.json', import.meta.url), 'utf8')) as { id: string; neighborhood: string }[]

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
    landUses: ['mixed-use', 'residential', 'park', 'civic', 'healthcare', 'commercial'].map((u, i) => ({ landUse: u, approvals: 4300 - i * 810, score: 0.4 - i * 0.03 })),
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

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')

/** The account the checks sign in with. Made up: nothing here reaches Firebase. */
export const ACCOUNT = { uid: 'e2e-user', email: 'pat@example.com', password: 'e2e-password' }

/** What the app sends the API as the signed-in player's token. Unsigned: the checks have no real API behind them. */
export const ID_TOKEN = [
  b64({ alg: 'RS256', kid: 'e2e', typ: 'JWT' }),
  b64({
    iss: 'https://securetoken.google.com/e2e-project',
    aud: 'e2e-project',
    sub: ACCOUNT.uid,
    user_id: ACCOUNT.uid,
    email: ACCOUNT.email,
    email_verified: true,
    iat: Math.floor(NOW.getTime() / 1000) - 60,
    auth_time: Math.floor(NOW.getTime() / 1000) - 60,
    exp: Math.floor(NOW.getTime() / 1000) + 3600,
  }),
  'e2e-signature',
].join('.')

/** What the pretend API has saved for ACCOUNT. Share one between pages to act as two devices. */
export interface FakeAccount {
  progress: { matches: { id: string; at: string }[] } | null
  epoch: number
  /** The dating profile's record: what the API keeps of it, or a note that it was deleted. */
  profile: { updatedAt: string; [field: string]: unknown } | null
  requests: { method: string; authorization: string | undefined }[]
}

export const newAccount = (): FakeAccount => ({ progress: null, epoch: 0, profile: null, requests: [] })

/**
 * Stands in for /api/progress. It follows the real API's rules for resets and for the dating
 * profile (worker/progress.ts: the newer edit wins, and a reset leaves it alone) but merges
 * only the list of matches; the real merge has its own tests.
 */
async function mockProgress(page: Page, account: FakeAccount) {
  await page.route('**/api/progress', (route) => {
    const request = route.request()
    account.requests.push({ method: request.method(), authorization: request.headers().authorization })
    if (request.headers().authorization !== `Bearer ${ID_TOKEN}`) return route.fulfill({ status: 401, json: { error: 'sign-in-required' } })
    if (request.method() === 'DELETE') {
      account.progress = null
      account.epoch++
      return route.fulfill({ json: { progress: null, epoch: account.epoch } })
    }
    const profile = () => (account.profile ? { profile: account.profile } : {})
    if (request.method() === 'GET') return route.fulfill({ json: { progress: account.progress, epoch: account.epoch, ...profile() } })
    const sent = request.postDataJSON() as { progress: NonNullable<FakeAccount['progress']>; epoch: number | null; profile?: FakeAccount['profile'] }
    if (sent.profile && (!account.profile || sent.profile.updatedAt > account.profile.updatedAt)) account.profile = sent.profile
    if (sent.epoch !== null && sent.epoch < account.epoch) return route.fulfill({ json: { progress: account.progress, epoch: account.epoch, replaced: true, ...profile() } })
    const matches = [...(account.progress?.matches ?? []), ...sent.progress.matches].filter((m, i, all) => all.findIndex((o) => o.id === m.id) === i)
    account.progress = { ...sent.progress, matches }
    return route.fulfill({ json: { progress: account.progress, epoch: account.epoch, replaced: false, ...profile() } })
  })
}

/**
 * Answers Firebase's sign-in requests, so the checks can sign in without a Firebase project,
 * and the API's saved-progress requests for that account. Only ACCOUNT's email and password
 * are accepted.
 */
export async function mockSignIn(page: Page, account: FakeAccount = newAccount()) {
  await mockProgress(page, account)
  const user = { localId: ACCOUNT.uid, email: ACCOUNT.email, emailVerified: true, displayName: '' }
  await page.route('https://identitytoolkit.googleapis.com/**', (route) => {
    const path = new URL(route.request().url()).pathname
    const sent = JSON.parse(route.request().postData() ?? '{}') as { email?: string; password?: string }
    if (path.endsWith('accounts:signInWithPassword')) {
      if (sent.email !== ACCOUNT.email || sent.password !== ACCOUNT.password) {
        return route.fulfill({ status: 400, json: { error: { code: 400, message: 'INVALID_LOGIN_CREDENTIALS' } } })
      }
      return route.fulfill({ json: { kind: 'identitytoolkit#VerifyPasswordResponse', ...user, registered: true, idToken: ID_TOKEN, refreshToken: 'e2e-refresh', expiresIn: '3600' } })
    }
    if (path.endsWith('accounts:lookup')) {
      return route.fulfill({ json: { users: [{ ...user, providerUserInfo: [{ providerId: 'password', email: ACCOUNT.email, federatedId: ACCOUNT.email, rawId: ACCOUNT.email }], validSince: '0', lastLoginAt: String(NOW.getTime()), createdAt: '0' }] } })
    }
    return route.fulfill({ json: {} })
  })
  await page.route('https://securetoken.googleapis.com/**', (route) =>
    route.fulfill({ json: { access_token: ID_TOKEN, id_token: ID_TOKEN, refresh_token: 'e2e-refresh', expires_in: '3600', token_type: 'Bearer', user_id: ACCOUNT.uid, project_id: 'e2e-project' } }),
  )
}

/**
 * Answers /b/<id> with the site's real share page (worker/sharePage.ts). The checks run against
 * the built site alone, with no Functions behind it, so without this those addresses don't exist.
 */
export async function serveSharePages(page: Page) {
  const sharePage = createSharePage(BUILDINGS as unknown as SharedBuilding[])
  await page.route(/\/b\/[^/?#]*$/, async (route) => {
    const res = sharePage(new Request(route.request().url(), { method: route.request().method() }))
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() })
  })
}

/** Opens one of the pages from the tab bar at the bottom. */
export const tab = (page: Page, name: 'Swipe' | 'Portfolio' | 'Leaderboards' | 'You') =>
  page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: name === 'Portfolio' ? /^Portfolio/ : name, exact: true })

/** Signs in through the You page's sheet and leaves the app on the You page. Needs mockSignIn. */
export async function signIn(page: Page) {
  await tab(page, 'You').click()
  await page.getByRole('button', { name: 'Sign in' }).click()
  const sheet = page.getByRole('dialog', { name: 'BuildSD account' })
  await sheet.getByLabel('Email').fill(ACCOUNT.email)
  await sheet.getByLabel('Password').fill(ACCOUNT.password)
  await sheet.getByRole('button', { name: 'Sign in' }).click()
  await expect(sheet.getByText(/^Signed in as/)).toBeVisible()
  await sheet.getByRole('button', { name: 'Done' }).click()
}

/** A made-up reply from GET /api/team-stats: every building, with four-digit counts. */
export function teamStatsReply(period = 'week', which = 'current') {
  const { from, to } = leaderboardReply(period, which)
  const days = Array.from({ length: period === 'week' ? 6 : 31 }, (_, i) => {
    const day = new Date(Date.UTC(2026, 11, 12 - i)).toISOString().slice(0, 10)
    return { day, approvals: 1840 - i * 31, denials: 5210 - i * 87, matches: 902 - i * 11 }
  }).reverse()
  return {
    period,
    which,
    from,
    to,
    updated: NOW.toISOString(),
    buildings: [
      ...BUILDINGS.map((b, i) => ({ building: b.id, approvals: 1412 - i * 137, denials: 3050 - i * 211, matches: 640 - i * 61 })),
      { building: 'a-building-that-was-retired', approvals: 12, denials: 41, matches: 3 },
    ],
    days,
  }
}

/** Answers the app's team-stats requests: with numbers for a team account, or "not found" for anyone else. */
export async function mockTeamStats(page: Page, onTeam: boolean, reply: (period: string, which: string) => object = teamStatsReply) {
  await page.route('**/api/team-stats*', (route) => {
    if (!onTeam || route.request().headers().authorization !== `Bearer ${ID_TOKEN}`) return route.fulfill({ status: 404, json: { error: 'not-found' } })
    const q = new URL(route.request().url()).searchParams
    return route.fulfill({ json: reply(q.get('period') ?? 'week', q.get('which') ?? 'current') })
  })
}

/**
 * Fails if the page scrolls sideways, if the top bar's contents don't fit inside the bar, or if
 * the parts of the bar that must always show (the approvals count and the streak length) are cut off.
 */
export async function expectFitsWidth(page: Page, what: string) {
  // Measure the real layout: before the web fonts arrive the fallback fonts are wider.
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  const m = await page.evaluate(() => {
    const bar = document.querySelector('.topbar')
    const clipped = [...document.querySelectorAll('.status-main')].filter((el) => {
      const part = el.getBoundingClientRect()
      const line = el.parentElement!.getBoundingClientRect()
      return part.left < line.left - 0.5 || part.right > line.right + 0.5 || part.bottom > line.bottom + 0.5
    })
    // A tab whose icon, label or count sticks out past the tab's own edges.
    const crowded = [...document.querySelectorAll('.tab')].filter((tab) => {
      const box = tab.getBoundingClientRect()
      return [...tab.children].some((child) => {
        const r = child.getBoundingClientRect()
        return r.left < box.left - 0.5 || r.right > box.right + 0.5
      })
    })
    // Anything drawn past the screen's edges. The page itself can't scroll sideways (.app clips),
    // so this is what catches content that would be cut off.
    const scrollsSideways = (el: Element) => ['auto', 'scroll'].includes(getComputedStyle(el).overflowX)
    const cutOff = [...document.querySelectorAll<HTMLElement>('.app *')].filter((el) => {
      if (!(el instanceof HTMLElement)) return false // not the insides of drawings
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) return false
      if (r.left >= -0.5 && r.right <= window.innerWidth + 0.5) return false
      if (el.closest('.visually-hidden, .slot-next, .confetti')) return false
      if (getComputedStyle(el).opacity === '0') return false // the deck's stamps before a drag
      for (let p = el.parentElement; p; p = p.parentElement) if (scrollsSideways(p)) return false // a row meant to scroll
      return true
    })
    return {
      view: window.innerWidth,
      page: document.documentElement.scrollWidth,
      barOverflow: bar ? bar.scrollWidth - bar.clientWidth : 0,
      clipped: clipped.map((el) => el.textContent),
      crowded: crowded.map((el) => el.textContent),
      cutOff: cutOff.map((el) => `${el.tagName.toLowerCase()}.${el.className} "${(el.textContent ?? '').trim().slice(0, 30)}"`),
    }
  })
  expect(m.page, `${what}: the page is wider than the ${m.view}px screen`).toBeLessThanOrEqual(m.view)
  expect(m.barOverflow, `${what}: the top bar's contents are wider than the bar at ${m.view}px`).toBeLessThanOrEqual(0)
  expect(m.clipped, `${what}: cut off in the top bar at ${m.view}px`).toEqual([])
  expect(m.crowded, `${what}: too wide for its tab at ${m.view}px`).toEqual([])
  expect(m.cutOff, `${what}: drawn past the edge of the ${m.view}px screen`).toEqual([])
}

/**
 * Makes the browser offer to install the game, as Chrome on Android does a moment after the
 * page loads. The player's answer to the prompt is `outcome`. Call after `open`.
 */
export async function offerInstall(page: Page, outcome: 'accepted' | 'dismissed' = 'accepted') {
  await page.evaluate((outcome) => {
    const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
    e.prompt = async () => {}
    e.userChoice = Promise.resolve({ outcome })
    window.dispatchEvent(e)
  }, outcome)
}

/** Makes the browser say it is Safari on an iPhone, which installs from its Share menu. Call before `open`. */
export async function asIphone(page: Page) {
  await page.addInitScript(() => {
    const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
    Object.defineProperty(navigator, 'userAgent', { get: () => ua })
  })
}
