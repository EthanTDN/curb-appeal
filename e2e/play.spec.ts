import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { BUILDING_IDS, ID_TOKEN, PHOTOS, PROFILE, TODAY, matchesWith, mockLeaderboards, mockSignIn, newAccount, offerInstall, open, openWithPhotos, progress, serveSharePages, signIn, tab } from './helpers'

const approve = /^Approve /

test('a first visit: intro, a match, and the match is still there after a reload', async ({ page }) => {
  await open(page, { firstVisit: true, alwaysMatch: true })
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(page.getByText('10 approvals', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: approve }).click()
  const match = page.getByRole('dialog', { name: "It's a match" })
  await expect(match).toBeVisible()
  await match.getByRole('button', { name: 'Keep swiping' }).click()
  await expect(page.getByText('9 approvals', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Portfolio 1' })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('button', { name: 'Portfolio 1' })).toBeVisible()
  await expect(page.getByText('9 approvals', { exact: true })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0) // the intro doesn't come back
})

test('nothing moves for a player who asked for reduced motion', async ({ page }) => {
  // Every check runs with reduced motion on (playwright.config.ts).
  const moving = () => page.evaluate(() => document.getAnimations().length)
  await open(page, { firstVisit: true, alwaysMatch: true })
  expect(await moving()).toBe(0)
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(page.locator('.slot-top')).toHaveClass(/is-hinting/)
  expect(await moving()).toBe(0)
  await page.getByRole('button', { name: approve }).click()
  await expect(page.getByRole('dialog', { name: "It's a match" })).toBeVisible()
  expect(await moving()).toBe(0)
})

test('with motion on, the swipe hint plays once and never gets in the way of a swipe', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, timezoneId: 'America/Los_Angeles', locale: 'en-US', reducedMotion: 'no-preference', serviceWorkers: 'block' })
  const page = await context.newPage()
  await open(page, { alwaysMatch: true })
  const top = page.locator('.slot-top')
  await expect(top).toHaveClass(/is-hinting/)
  expect(await top.evaluate((el) => el.getAnimations().map((a) => (a as CSSAnimation).animationName))).toContain('hint-card')

  // Dragging while the hint is still playing: the card follows the pointer straight away.
  const box = (await top.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + 200)
  await page.mouse.down()
  await expect(top).not.toHaveClass(/is-hinting/)
  await page.mouse.move(box.x + box.width / 2 + 180, box.y + 200, { steps: 6 })
  expect((await top.boundingBox())!.x).toBeGreaterThan(box.x + 100)
  await page.mouse.up()

  // That was an approval, and here it matches: the celebration plays, with confetti.
  const match = page.getByRole('dialog', { name: "It's a match" })
  await expect(match).toBeVisible()
  expect(await match.evaluate((el) => el.getAnimations({ subtree: true }).some((a) => (a as CSSAnimation).animationName === 'confetti'))).toBe(true)
  await match.getByRole('button', { name: 'Keep swiping' }).click()
  await expect(page.locator('.slot-top')).not.toHaveClass(/is-hinting/)
  await context.close()
})

test('on a computer the buttons show their arrow keys, and the keys work', async ({ page }) => {
  await open(page)
  // A phone never sees the hints.
  await expect(page.locator('.keycap').first()).toBeHidden()

  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(page.locator('.act-deny .keycap')).toHaveText('←')
  await expect(page.locator('.act-approve .keycap')).toBeVisible()
  // The hints are not part of the buttons' names.
  const first = await page.locator('.slot-top .building-name').innerText()
  await expect(page.getByRole('button', { name: `Deny ${first}`, exact: true })).toBeVisible()

  // Up opens the full profile and Escape closes it, with the same card still on top.
  await expect(page.getByRole('button', { name: 'Full profile', exact: true }).locator('.keycap')).toHaveText('↑')
  await page.keyboard.press('ArrowUp')
  await expect(page.getByRole('dialog', { name: `${first} profile` })).toBeVisible()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.slot-top .building-name')).toHaveText(first)

  await page.keyboard.press('ArrowLeft')
  await expect(page.locator('.slot-top .building-name')).not.toHaveText(first)
  await expect(page.getByText('Building 2 of')).toBeVisible()

  // Undo shows its key too, and the key works.
  const undo = page.getByRole('button', { name: `Undo denying ${first}. You get one undo a day.`, exact: true })
  await expect(undo.locator('.keycap')).toHaveText('Z')
  await page.keyboard.press('z')
  await expect(page.locator('.slot-top .building-name')).toHaveText(first)
  await expect(undo).toHaveCount(0)
})

test("the building of the day opens the deck wearing its tag, and it's the only card that does", async ({ page }) => {
  await open(page)
  const tag = page.locator('.slot-top .day-tag')
  await expect(tag).toHaveText('Building of the day')
  // The tag sits inside the picture, flush with its bottom-left corner.
  const [photo, box] = await Promise.all([page.locator('.slot-top .card-photo').boundingBox(), tag.boundingBox()])
  expect(Math.abs(box!.x - photo!.x)).toBeLessThan(4)
  expect(box!.y + box!.height).toBeLessThanOrEqual(photo!.y + photo!.height + 1)
  expect(box!.y + box!.height).toBeGreaterThan(photo!.y + photo!.height - 6)

  await page.getByRole('button', { name: 'Full profile' }).click()
  await expect(page.getByRole('dialog').getByText("First in everyone's deck today.")).toBeVisible()
  await page.getByRole('button', { name: 'Close profile' }).click()
  await page.getByRole('button', { name: /^Deny / }).click()
  await expect(page.getByText(/^Building 2 of \d+ today/)).toBeVisible()
  await expect(page.locator('.day-tag')).toHaveCount(0)
})

test('denying is free', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: /^Deny / }).click()
  await expect(page.getByText(/^Building 2 of \d+ today/)).toBeVisible()
  await expect(page.getByText('10 approvals', { exact: true })).toBeVisible()
})

test('a denial can be undone once a day, and the building comes back to be decided again', async ({ page }) => {
  await open(page, { alwaysMatch: true })
  const undo = page.getByRole('button', { name: /^Undo denying / })
  await expect(undo).toHaveCount(0)
  const name = await page.locator('.slot-top h2').innerText()
  await page.getByRole('button', { name: /^Deny / }).click()
  await expect(page.locator('.slot-top h2')).not.toHaveText(name)
  await expect(page.getByText('Building 2 of 10 today.', { exact: true })).toBeVisible()

  // Still on offer after closing and reopening the game.
  await page.reload()
  await expect(undo).toHaveAccessibleName(`Undo denying ${name}. You get one undo a day.`)
  await undo.click()
  await expect(page.locator('.slot-top h2')).toHaveText(name)
  await expect(page.getByText("Back on top. That was today's undo.", { exact: true })).toBeVisible()
  await expect(undo).toHaveCount(0)

  // Approving it this time costs an approval like any other, and can match.
  await page.getByRole('button', { name: `Approve ${name}` }).click()
  await page.getByRole('dialog', { name: "It's a match" }).getByRole('button', { name: 'Keep swiping' }).click()
  await expect(page.getByText('9 approvals', { exact: true })).toBeVisible()
  await expect(page.getByText('Building 2 of 10 today. Denying is free.')).toBeVisible()

  // The undo is spent for today.
  await page.getByRole('button', { name: /^Deny / }).click()
  await expect(page.getByText('Building 3 of 10 today. Denying is free.')).toBeVisible()
  await expect(undo).toHaveCount(0)
})

test('the pages behind the tabs are fetched once the deck is up, so a tab opens without a wait', async ({ page }) => {
  const fetched = new Set<string>()
  page.on('response', (r) => {
    const name = r.url().match(/assets\/(Portfolio|YouPage|Leaderboards)-[\w-]+\.js$/)?.[1]
    if (name && r.ok()) fetched.add(name)
  })
  await mockLeaderboards(page)
  await open(page)
  await expect(page.getByRole('button', { name: approve })).toBeVisible()
  // Nobody has tapped a tab yet.
  await expect.poll(() => [...fetched].sort()).toEqual(['Leaderboards', 'Portfolio', 'YouPage'])

  // With its code in hand a page is on screen the moment its tab is tapped.
  await page.evaluate(() => {
    const seen: string[] = []
    new MutationObserver(() => {
      if (document.querySelector('.main > .loading')) seen.push('loading')
    }).observe(document.body, { childList: true, subtree: true })
    ;(window as unknown as { loadingSeen: string[] }).loadingSeen = seen
  })
  await tab(page, 'You').click()
  await expect(page.getByRole('heading', { name: 'You', exact: true })).toBeVisible()
  await tab(page, 'Portfolio').click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { loadingSeen: string[] }).loadingSeen)).toEqual([])
})

test('what opens over the deck is fetched just after the deck is up, before any tap', async ({ page }) => {
  const fetched = new Set<string>()
  page.on('response', (r) => {
    const name = r.url().match(/assets\/(MatchScreen|ProfileSheet|Intro|EmptyStates|AccountSheet)-[\w-]+\.js$/)?.[1]
    if (name && r.ok()) fetched.add(name)
  })
  await open(page, { alwaysMatch: true })
  await expect(page.getByRole('button', { name: approve })).toBeVisible()
  await expect.poll(() => [...fetched].sort()).toEqual(['AccountSheet', 'EmptyStates', 'Intro', 'MatchScreen', 'ProfileSheet'])
  // So the first match shows the moment the card has flown.
  await page.getByRole('button', { name: approve }).click()
  await expect(page.getByRole('dialog', { name: "It's a match" })).toBeVisible()
})

/**
 * Some browsers remember a file that failed to download and fail every later import of its
 * address without asking the network again. This acts like one: the file's plain address never
 * loads, so only a try under a fresh address (src/retryImport.ts) can, once `net.up` is set.
 */
async function rememberFailure(page: Page, file: string) {
  const net = { up: false }
  await page.route(new RegExp(`assets/${file}-[\\w-]+\\.js(\\?.*)?$`), (route) =>
    net.up && new URL(route.request().url()).searchParams.has('retry') ? route.continue() : route.abort(),
  )
  return net
}

test("a sheet whose code didn't arrive opens on the next try", async ({ page }) => {
  const net = await rememberFailure(page, 'ProfileSheet')
  await open(page)
  await page.getByRole('button', { name: 'Full profile' }).click()
  // Nothing opens, and the deck carries on as it was.
  await page.waitForTimeout(300)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: approve })).toBeEnabled()

  net.up = true
  await page.getByRole('button', { name: 'Full profile' }).click()
  await expect(page.getByRole('dialog', { name: /profile$/ })).toBeVisible()
})

test("a page that can't be fetched says so, and loads on a second try", async ({ page }) => {
  const net = await rememberFailure(page, 'YouPage')
  await open(page)
  await tab(page, 'You').click()
  await expect(page.getByRole('heading', { name: "Couldn't load this page" })).toBeVisible()
  // The rest of the game is untouched.
  await tab(page, 'Swipe').click()
  await expect(page.getByRole('button', { name: approve })).toBeVisible()

  net.up = true
  await tab(page, 'You').click()
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'You', exact: true })).toBeVisible()
})

test("the phone's Back button closes what is open, and never needs a second press", async ({ page }) => {
  await open(page, { progress: progress({ matches: matchesWith(BUILDING_IDS.slice(0, 3)) }) })
  const top = page.locator('.slot-top .building-name')
  const first = await top.innerText()
  /** How many of the game's own entries the browser's history is on top of. */
  const depth = () => page.evaluate(() => (history.state as { curbAppealDepth?: number } | null)?.curbAppealDepth ?? 0)

  // A profile over the deck.
  await page.getByRole('button', { name: 'Full profile', exact: true }).click()
  await expect(page.getByRole('dialog', { name: `${first} profile` })).toBeVisible()
  await expect.poll(depth).toBe(1)
  expect(page.url()).toContain('?b=')
  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(top).toHaveText(first)
  expect(page.url()).not.toContain('?b=')

  // A profile over another page: Back closes the profile, then leaves the page.
  await tab(page, 'Portfolio').click()
  await page.locator('.tile').first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect.poll(depth).toBe(2)
  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(tab(page, 'Portfolio')).toHaveAttribute('aria-current', 'page')
  await page.goBack()
  await expect(tab(page, 'Swipe')).toHaveAttribute('aria-current', 'page')
  await expect(top).toHaveText(first)

  // Going from tab to tab is one step, not one each.
  await tab(page, 'Portfolio').click()
  await tab(page, 'You').click()
  await expect.poll(depth).toBe(1)
  await page.goBack()
  await expect(tab(page, 'Swipe')).toHaveAttribute('aria-current', 'page')

  // Closed with Escape, a profile leaves nothing behind: the next Back leaves the game.
  await page.getByRole('button', { name: 'Full profile', exact: true }).click()
  await expect.poll(depth).toBe(1)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect.poll(depth).toBe(0)
  await page.goBack()
  expect(page.url()).toBe('about:blank')
})

test("Back closes a building's profile opened by a link", async ({ page }) => {
  await open(page, {}, `./?b=${BUILDING_IDS[4]}`)
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect.poll(() => page.evaluate(() => (history.state as { curbAppealDepth?: number } | null)?.curbAppealDepth ?? 0)).toBe(1)
  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: approve })).toBeVisible()
  await expect.poll(() => page.url()).not.toContain('?b=')
})

test("the game's name is on screen while its code is still downloading", async ({ page }) => {
  // Hold the game's script back for a moment, as a slow connection would.
  await page.route(/\/assets\/index-[\w-]+\.js$/, async (route) => {
    await new Promise((done) => setTimeout(done, 1500))
    await route.continue()
  })
  const opening = open(page)
  await expect(page.locator('#root .topbar .wordmark')).toHaveText('Curb Appeal')
  await expect(page.locator('#root .boot').getByRole('status')).toHaveText('Loading buildings…')
  await expect(page.getByRole('button', { name: approve })).toHaveCount(0)
  await opening
  // The game takes the first screen's place.
  await expect(page.getByRole('button', { name: approve })).toBeVisible()
  await expect(page.locator('.boot')).toHaveCount(0)
  await expect(page.locator('.wordmark')).toHaveCount(1)
})

test('with JavaScript switched off the page says what it needs', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 568 } })
  const page = await context.newPage()
  await page.goto('./')
  await expect(page.locator('.wordmark')).toHaveText('Curb Appeal')
  await expect(page.getByRole('heading', { name: 'Curb Appeal needs JavaScript' })).toBeVisible()
  // Nothing is loading, so nothing says it is.
  await expect(page.getByText('Loading buildings…')).toBeHidden()
  const heading = await page.getByRole('heading', { name: 'Curb Appeal needs JavaScript' }).boundingBox()
  expect(heading!.x).toBeGreaterThanOrEqual(0)
  expect(heading!.x + heading!.width).toBeLessThanOrEqual(320)
  await context.close()
})

test('a failed download of the building list can be retried', async ({ page }) => {
  await page.route(/buildings-[\w-]+\.json$/, (route) => route.abort())
  await open(page)
  await expect(page.getByRole('heading', { name: "Couldn't load the buildings" })).toBeVisible()
  await page.unroute(/buildings-[\w-]+\.json$/)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('button', { name: approve })).toBeVisible()
})

test('swipes are sent to the API in batches, and when the app is hidden', async ({ page }) => {
  const batches: { device: string; events: { building: string; direction: string; matched: boolean; day: string }[] }[] = []
  await page.route('**/api/swipes', async (route) => {
    batches.push(route.request().postDataJSON())
    await route.fulfill({ json: { accepted: batches.at(-1)!.events.length } })
  })
  await open(page)
  const deny = page.getByRole('button', { name: /^Deny / })

  // Nothing is sent until five swipes are waiting.
  for (let i = 0; i < 4; i++) await deny.click()
  expect(batches).toHaveLength(0)
  await deny.click()
  await expect.poll(() => batches.length).toBe(1)
  expect(batches[0].device).toMatch(/^[0-9a-f-]{36}$/)
  expect(batches[0].events).toHaveLength(5)
  expect(new Set(batches[0].events.map((e) => e.building)).size).toBe(5)
  for (const e of batches[0].events) expect(e).toMatchObject({ direction: 'deny', matched: false, day: TODAY })

  // One more swipe waits, until the player leaves the app.
  await page.getByRole('button', { name: /^Approve / }).click()
  expect(batches).toHaveLength(1)
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(() => batches.length).toBe(2)
  expect(batches[1].device).toBe(batches[0].device)
  expect(batches[1].events).toHaveLength(1)
  expect(batches[1].events[0].direction).toBe('approve')
  // The app forgets the batch once the API's reply has arrived, a moment after the request.
  await expect.poll(() => page.evaluate(() => localStorage.getItem('curb-appeal:outbox'))).toBeNull()
})

test('swipes wait on the device while the API is unreachable, and go out at the next launch', async ({ page }) => {
  let online = false
  const batches: { events: unknown[] }[] = []
  await page.route('**/api/swipes', async (route) => {
    if (!online) return route.abort()
    batches.push(route.request().postDataJSON())
    await route.fulfill({ json: { accepted: 5 } })
  })
  await open(page)
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: /^Deny / }).click()
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('curb-appeal:outbox') ?? '[]').length)).toBe(5)

  online = true
  await page.reload()
  await expect.poll(() => batches.length).toBe(1)
  expect(batches[0].events).toHaveLength(5)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('curb-appeal:outbox'))).toBeNull()
})

test("a signed-in player's portfolio is saved to the account, shows up on a second device, and a reset reaches both", async ({ page, browser, baseURL }) => {
  const account = newAccount()
  const hide = (p: typeof page) =>
    p.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })

  // The phone: one match made before signing in.
  await mockSignIn(page, account)
  await open(page, { alwaysMatch: true })
  await page.getByRole('button', { name: approve }).click()
  await page.getByRole('button', { name: 'Keep swiping' }).click()
  expect(account.requests).toHaveLength(0) // nothing is sent for a signed-out player

  // Signing in adds it to the account.
  await signIn(page)
  await expect.poll(() => account.progress?.matches.length).toBe(1)

  // A match made after that is saved when the player leaves the app.
  await tab(page, 'Swipe').click()
  await page.getByRole('button', { name: approve }).click()
  await page.getByRole('button', { name: 'Keep swiping' }).click()
  await hide(page)
  await expect.poll(() => account.progress?.matches.length).toBe(2)
  for (const request of account.requests) expect(request).toEqual({ method: 'PUT', authorization: `Bearer ${ID_TOKEN}` })

  // The laptop: a fresh browser with nothing saved.
  const other = await browser.newContext({ baseURL, viewport: { width: 1024, height: 768 }, timezoneId: 'America/Los_Angeles', locale: 'en-US', reducedMotion: 'reduce', serviceWorkers: 'block' })
  const laptop = await other.newPage()
  await mockSignIn(laptop, account)
  await open(laptop)
  await expect(laptop.getByRole('button', { name: 'Portfolio', exact: true })).toBeVisible()
  await signIn(laptop)
  await expect(laptop.getByRole('button', { name: 'Portfolio 2' })).toBeVisible()

  // Resetting on the laptop empties the account, and the phone at its next launch.
  await laptop.getByRole('button', { name: 'Reset progress' }).click()
  await laptop.getByRole('button', { name: 'Tap again to remove all matches, on every device' }).click()
  await expect.poll(() => account.epoch).toBe(1)
  await expect(laptop.getByRole('button', { name: 'Portfolio', exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Portfolio', exact: true })).toBeVisible()
  expect(account.progress).toBeNull()
  await other.close()
})

test("a signed-in player's dating profile follows them to a second device, without their name", async ({ page, browser, baseURL }) => {
  const account = newAccount()

  // The phone has a profile, made before signing in.
  await mockSignIn(page, account)
  await open(page, { profile: PROFILE })
  await signIn(page)
  await expect.poll(() => account.profile?.avatar).toBe(PROFILE.avatar)
  // The name was typed by the player, so it stays on the phone.
  expect(JSON.stringify(account.profile)).not.toContain(PROFILE.name)
  expect(Object.keys(account.profile!).sort()).toEqual(['answers', 'avatar', 'lookingFor', 'updatedAt', 'version'])

  // The laptop: a fresh browser with no profile.
  const other = await browser.newContext({ baseURL, viewport: { width: 1024, height: 768 }, timezoneId: 'America/Los_Angeles', locale: 'en-US', reducedMotion: 'reduce', serviceWorkers: 'block' })
  const laptop = await other.newPage()
  await mockSignIn(laptop, account)
  await open(laptop)
  await signIn(laptop)
  await expect(laptop.getByRole('heading', { name: 'Anonymous admirer' })).toBeVisible()
  await expect(laptop.getByText('Looking for')).toBeVisible()

  // Deleting it on the laptop reaches the account, and the phone at its next launch.
  await laptop.getByRole('button', { name: 'Delete profile' }).click()
  await laptop.getByRole('button', { name: 'Tap again to delete your profile' }).click()
  await laptop.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(() => account.profile?.deleted).toBe(true)
  await page.reload()
  await tab(page, 'You').click()
  await expect(page.getByRole('button', { name: 'Make your profile' })).toBeVisible()
  await other.close()
})

test('a link to a building opens its profile, and the address follows the open profile', async ({ page, context, baseURL }) => {
  const id = BUILDING_IDS[3]
  await open(page, {}, `./?b=${id}`)
  const sheet = page.getByRole('dialog', { name: / profile$/ })
  await expect(sheet).toBeVisible()

  // On a computer, sharing copies the link, ready to paste into Discord.
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await sheet.getByRole('button', { name: 'Share this building' }).click()
  await expect(sheet.getByText('Link copied. Paste it in Discord!')).toBeVisible()
  // The link is the building's share page, which previews with its name wherever it is pasted.
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${baseURL}b/${id}`)

  // Closing the profile cleans the address; opening another one from the deck sets it again.
  await sheet.getByRole('button', { name: 'Close profile' }).click()
  await expect(page).toHaveURL(baseURL!)
  await page.getByRole('button', { name: 'Full profile' }).click()
  await expect(page).toHaveURL(/\?b=[a-z0-9-]+$/)

  // A link to a building the game doesn't have just opens the game.
  await page.goto('./?b=no-such-building')
  await expect(page.getByRole('button', { name: /^Approve / })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page).toHaveURL(baseURL!)
})

test('a match shared from a phone carries the link to its building', async ({ page, baseURL }) => {
  // Stand in for a phone's share sheet and keep what it was handed.
  await page.addInitScript(() => {
    const kept = window as unknown as { shared?: { text?: string; files: number } }
    navigator.canShare = () => true
    navigator.share = (data) => {
      kept.shared = { text: data?.text, files: data?.files?.length ?? 0 }
      return Promise.resolve()
    }
  })
  await open(page, { alwaysMatch: true })
  const name = await page.locator('.slot-top .building-name').innerText()
  await page.getByRole('button', { name: /^Approve / }).click()
  const match = page.getByRole('dialog', { name: "It's a match" })
  await match.getByRole('button', { name: 'Share' }).click()
  await expect(match.getByText('Shared')).toBeVisible()
  const shared = await page.evaluate(() => (window as unknown as { shared: { text: string; files: number } }).shared)
  expect(shared.files).toBe(1)
  const [text, link] = shared.text.split('\n')
  // The day's first card is the building of the day, and the text says so.
  expect(text).toBe(`I matched with today's building of the day, ${name}, on Curb Appeal`)
  expect(link).toMatch(new RegExp(`^${baseURL!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}b/[a-z0-9-]+$`))

  // And the link really opens that building: its share page sends the browser on to the game.
  await serveSharePages(page)
  await page.goto(link)
  await expect(page.getByRole('dialog', { name: `${name} profile` })).toBeVisible()
})

test('sharing a match makes a real image', async ({ page }) => {
  // Desktop Chromium has no share sheet, so the image is downloaded: the same canvas and fonts
  // a phone would hand to its share sheet.
  await open(page, { alwaysMatch: true })
  await page.getByRole('button', { name: /^Approve / }).click()
  const match = page.getByRole('dialog', { name: "It's a match" })
  const [download] = await Promise.all([page.waitForEvent('download'), match.getByRole('button', { name: 'Share' }).click()])
  expect(download.suggestedFilename()).toMatch(/^curb-appeal-.+\.png$/)
  const png = readFileSync(await download.path())
  expect(png.subarray(1, 4).toString()).toBe('PNG')
  // Width and height are stored at bytes 16 and 20 of a PNG.
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350])
  await expect(match.getByText('Image saved. Post it in Discord!')).toBeVisible()
})

test("sharing the leaderboard's top building makes a real image", async ({ page }) => {
  await mockLeaderboards(page)
  await open(page)
  await tab(page, 'Leaderboards').click()
  const share = page.getByRole('button', { name: 'Share the top building' })
  const [download] = await Promise.all([page.waitForEvent('download'), share.click()])
  expect(download.suggestedFilename()).toBe(`curb-appeal-top-${BUILDING_IDS[0]}.png`)
  const png = readFileSync(await download.path())
  expect(png.subarray(1, 4).toString()).toBe('PNG')
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350])
  await expect(page.getByText('Image saved. Post it in Discord!')).toBeVisible()
})

test('sharing a streak milestone makes a real image', async ({ page }) => {
  await open(page, {
    progress: progress({ swipesToday: 10, seenToday: BUILDING_IDS.slice(0, 10), approvedToday: BUILDING_IDS.slice(0, 10), totals: { approved: 10, denied: 0 }, streak: { count: 30, lastDay: TODAY } }),
  })
  await expect(page.getByText('30 days in a row: a whole month.')).toBeVisible()
  const share = page.getByRole('button', { name: 'Share your 30-day streak' })
  const [download] = await Promise.all([page.waitForEvent('download'), share.click()])
  expect(download.suggestedFilename()).toBe('curb-appeal-streak-30.png')
  const png = readFileSync(await download.path())
  expect(png.subarray(1, 4).toString()).toBe('PNG')
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350])
  await expect(page.getByText('Image saved. Post it in Discord!')).toBeVisible()
})

test("a photo that can't be loaded gives way to the next photo, or to the illustration", async ({ page }) => {
  // Matched buildings leave the deck, so Sample Point (photos, first in the deck today) stays unmatched.
  await openWithPhotos(page, { progress: progress({ matches: matchesWith(['jacaranda-flats', PHOTOS.missing]) }) })
  const brokenPictures = () => page.evaluate(() => [...document.images].filter((img) => img.complete && img.naturalWidth === 0).map((img) => img.src))

  // The deck's first card has a photo that loads.
  const top = page.locator('.slot-top .card-photo img')
  await expect(top).toBeVisible()
  await expect.poll(() => top.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)

  // Its profile has a second photo that is missing: stepping to it drops it, leaving the one that loads.
  await page.getByRole('button', { name: 'Full profile' }).click()
  const profile = page.getByRole('dialog')
  await profile.getByRole('button', { name: 'Next photo' }).click()
  await expect(profile.getByRole('img', { name: 'A pale tower under a blue sky' })).toBeVisible()
  await expect(profile.getByRole('button', { name: 'Next photo' })).toHaveCount(0)
  expect(await brokenPictures()).toEqual([])
  await profile.getByRole('button', { name: 'Close' }).click()

  // In the portfolio, the building whose only photo is missing shows its illustration.
  await tab(page, 'Portfolio').click()
  await expect(page.locator('.tile img')).toHaveCount(1)
  await expect(page.getByRole('button', { name: /Lorem Lofts/ }).locator('svg.tile-art')).toBeVisible()
  expect(await brokenPictures()).toEqual([])
})

test('sharing a match with a photo still makes a real image, drawn from the illustration', async ({ page }) => {
  await openWithPhotos(page, { alwaysMatch: true })
  await page.getByRole('button', { name: /^Approve / }).click()
  const match = page.getByRole('dialog', { name: "It's a match" })
  await expect(match.locator('.match-art img')).toBeVisible()
  const [download] = await Promise.all([page.waitForEvent('download'), match.getByRole('button', { name: 'Share' }).click()])
  const png = readFileSync(await download.path())
  expect(png.subarray(1, 4).toString()).toBe('PNG')
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350])
  await expect(match.getByText('Image saved. Post it in Discord!')).toBeVisible()
})

test('the game can be installed when the browser offers, and the end-of-day tip can be hidden for good', async ({ page }) => {
  const outOfApprovals = progress({ swipesToday: 10, seenToday: BUILDING_IDS.slice(0, 10), approvedToday: BUILDING_IDS.slice(0, 10) })
  await open(page, { progress: outOfApprovals })
  const tip = page.getByRole('complementary', { name: 'Install Curb Appeal' })
  // Nothing is offered until the browser says the game can be installed.
  await expect(page.getByRole('heading', { name: "That's all your approvals for today" })).toBeVisible()
  await expect(tip).toHaveCount(0)
  await offerInstall(page)
  await expect(tip).toBeVisible()

  await tip.getByRole('button', { name: 'Hide this tip' }).click()
  await expect(tip).toHaveCount(0)
  await page.reload()
  await offerInstall(page)
  await expect(page.getByRole('heading', { name: "That's all your approvals for today" })).toBeVisible()
  await expect(tip).toHaveCount(0)

  // The You page still offers it.
  await tab(page, 'You').click()
  await page.getByRole('button', { name: 'Install' }).click()
  await expect(page.getByText('Installed. Look for Curb Appeal on your home screen.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Install' })).toHaveCount(0)
})

test('a quick flick decides a card from closer in than a slow drag has to go', async ({ page }) => {
  await open(page, { alwaysMatch: true })
  const top = page.locator('.slot-top')
  const approve = page.getByRole('button', { name: /^Approve / })
  const first = await approve.getAttribute('aria-label')
  const grab = async () => {
    const box = (await top.boundingBox())!
    const at = { x: box.x + box.width / 2, y: box.y + 200 }
    await page.mouse.move(at.x, at.y)
    await page.mouse.down()
    return at
  }

  // A short drag that comes to rest: let go, and the card is still there.
  let at = await grab()
  await page.mouse.move(at.x + 70, at.y, { steps: 4 })
  await page.waitForTimeout(300)
  await page.mouse.up()
  await expect(approve).toHaveAttribute('aria-label', first!)
  await expect(page.getByRole('dialog')).toBeHidden()

  // The same distance in one quick stroke to the left: denied, and the next building is up.
  at = await grab()
  await page.mouse.move(at.x - 70, at.y, { steps: 3 })
  await page.mouse.up()
  await expect(approve).not.toHaveAttribute('aria-label', first!)

  // And to the right: approved, which here is a match.
  at = await grab()
  await page.mouse.move(at.x + 70, at.y, { steps: 3 })
  await page.mouse.up()
  await expect(page.getByRole('dialog', { name: "It's a match" })).toBeVisible()
})

test('on a slow connection the illustration stands in until the photo arrives', async ({ page }) => {
  await openWithPhotos(page, {}, 1500)
  const card = page.locator('.slot-top')
  const illustration = card.getByRole('img', { name: /^Illustration of Sample Point/ })
  await expect(illustration).toBeVisible()
  await expect(card.getByRole('img', { name: 'A pale tower under a blue sky' })).toBeVisible()
  await expect(illustration).toBeHidden()
})
