// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { GameState } from '../src/game/game'
import { createApi, type Env } from './api'
import { playerHash } from './hash'
import { MAX_LIST, MAX_PROGRESS_BYTES, parseEpoch, parseProgress } from './progress'
import { DEVICE_A, DEVICE_B, TEST_BUILDINGS, TEST_SECRET, caller, startTestDb, type TestDb } from './testDb'
import { TEST_PROJECT, bearer, tokenMaker, type TokenMaker } from './testTokens'

const NOW = new Date('2026-12-12T20:00:00Z')
const TODAY = '2026-12-12'
const known = (id: string) => /^b\d\d$/.test(id) || id === 'retired-tower'

function progress(extra: Partial<GameState> = {}): GameState {
  return { version: 1, day: TODAY, swipesToday: 0, seenToday: [], approvedToday: [], matches: [], totals: { approved: 0, denied: 0 }, ...extra }
}
const match = (id: string, at = '2026-12-10T18:00:00.000Z') => ({ id, at })

describe('parseProgress', () => {
  const full = progress({
    swipesToday: 3,
    seenToday: ['b01', 'b02', 'b03'],
    approvedToday: ['b01'],
    lastSeen: { b02: TODAY, b03: TODAY, b09: '2026-12-01' },
    matches: [match('b01'), match('retired-tower', '2026-11-02T08:00:00.000Z')],
    totals: { approved: 12, denied: 30 },
    streak: { count: 4, lastDay: TODAY },
  })

  it('keeps a real save as it is', () => {
    expect(parseProgress(full, TODAY, known)).toEqual(full)
    expect(parseProgress(progress(), TODAY, known)).toEqual(progress())
  })

  it('keeps only the fields the game uses', () => {
    const parsed = parseProgress({ ...full, email: 'someone@example.com', swipesToday: 99, totals: { ...full.totals, note: 'x' } }, TODAY, known)
    expect(parsed).toEqual(full)
  })

  it('drops buildings that have never shipped, and repeats', () => {
    const parsed = parseProgress(
      progress({ seenToday: ['b01', 'nope', 'b01'], approvedToday: ['nope'], lastSeen: { nope: TODAY, b02: TODAY }, matches: [match('nope'), match('b05')] }),
      TODAY,
      known,
    )
    expect(parsed).toMatchObject({ seenToday: ['b01'], swipesToday: 1, approvedToday: [], lastSeen: { b02: TODAY }, matches: [match('b05')] })
  })

  it('accepts a save from before approvals had their own limit', () => {
    const { approvedToday: _, ...old } = progress({ seenToday: ['b01', 'b02'] })
    const parsed = parseProgress(old, TODAY, known)
    expect(parsed?.seenToday).toEqual(['b01', 'b02'])
    expect(parsed && 'approvedToday' in parsed).toBe(false)
  })

  it("accepts yesterday's or tomorrow's date, and nothing further off", () => {
    expect(parseProgress(progress({ day: '2026-12-11' }), TODAY, known)).not.toBeNull()
    expect(parseProgress(progress({ day: '2026-12-13' }), TODAY, known)).not.toBeNull()
    expect(parseProgress(progress({ day: '2026-12-10' }), TODAY, known)).toBeNull()
    expect(parseProgress(progress({ day: '2026-12-14' }), TODAY, known)).toBeNull()
  })

  it("keeps the streak's record, in the one form the app writes it", () => {
    const record = (streak: unknown) => parseProgress({ ...full, streak }, TODAY, known)?.streak
    expect(record({ count: 2, lastDay: TODAY, best: 9 })).toEqual({ count: 2, lastDay: TODAY, best: 9 })
    // A record no longer than the streak running says nothing more, so it isn't stored.
    expect(record({ count: 4, lastDay: TODAY, best: 4 })).toEqual({ count: 4, lastDay: TODAY })
    expect(record({ count: 4, lastDay: TODAY })).toEqual({ count: 4, lastDay: TODAY })
  })

  it('refuses anything that is not a save', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => `b${String(i % 60 + 1).padStart(2, '0')}`)
    const bad: unknown[] = [
      null, 'progress', [], {}, { ...full, version: 2 }, { ...full, day: 'today' }, { ...full, day: '2026-02-30' },
      { ...full, seenToday: 'b01' }, { ...full, seenToday: [1] }, { ...full, seenToday: many(41) }, { ...full, approvedToday: many(11) },
      { ...full, approvedToday: null }, { ...full, matches: {} }, { ...full, matches: [null] }, { ...full, matches: [{ id: 'b01' }] },
      { ...full, matches: [{ id: 'b01', at: 'last week' }] }, { ...full, matches: [{ id: 'b01', at: `2026-12-10T18:00:00.000Z${' '.repeat(40)}` }] },
      { ...full, matches: Array.from({ length: MAX_LIST + 1 }, () => match('b01')) },
      { ...full, totals: null }, { ...full, totals: { approved: -1, denied: 0 } }, { ...full, totals: { approved: 1.5, denied: 0 } }, { ...full, totals: { approved: 1e12, denied: 0 } },
      { ...full, lastSeen: [] }, { ...full, lastSeen: { b01: 'yesterday' } }, { ...full, lastSeen: null },
      { ...full, streak: null }, { ...full, streak: { count: 0, lastDay: TODAY } }, { ...full, streak: { count: 4, lastDay: TODAY, best: 3 } },
      { ...full, streak: { count: 4, lastDay: TODAY, best: 'lots' } }, { ...full, streak: { count: 4, lastDay: TODAY, best: 1e12 } }, { ...full, streak: { count: 2, lastDay: 'x' } }, { ...full, streak: 'long' },
    ]
    for (const value of bad) expect(parseProgress(value, TODAY, known), JSON.stringify(value)?.slice(0, 80)).toBeNull()
  })

  describe('second thoughts: the last swipe and the undo', () => {
    const AT = '2026-12-12T19:00:00.000Z'
    const last = { day: TODAY, id: 'b03', direction: 'deny' as const, at: AT }

    it('keeps both as they are', () => {
      const save = { ...full, last, undo: { day: TODAY, id: 'b02', redone: true } }
      expect(parseProgress(save, TODAY, known)).toEqual(save)
      const waiting = { ...full, undo: { day: TODAY, id: 'b02' } }
      expect(parseProgress(waiting, TODAY, known)).toEqual(waiting)
    })

    it('keeps only their own fields', () => {
      const parsed = parseProgress({ ...full, last: { ...last, note: 'x' }, undo: { day: TODAY, id: 'b02', redone: false, note: 'x' } }, TODAY, known)
      expect(parsed).toEqual({ ...full, last, undo: { day: TODAY, id: 'b02' } })
    })

    it('drops ones from another day, or for a building that is not in the save', () => {
      const stale = parseProgress({ ...full, last: { ...last, day: '2026-12-11' }, undo: { day: '2026-12-11', id: 'b02' } }, TODAY, known)
      expect(stale).toEqual(full)
      // The last swipe has to be one of today's buildings; the undo's building has to exist.
      const strays = parseProgress({ ...full, last: { ...last, id: 'b09' }, undo: { day: TODAY, id: 'nope' } }, TODAY, known)
      expect(strays).toEqual(full)
    })

    it('refuses a save where either is the wrong shape', () => {
      const bad: unknown[] = [
        { ...full, last: null }, { ...full, last: 'b03' }, { ...full, last: { ...last, id: 3 } }, { ...full, last: { ...last, day: 'today' } },
        { ...full, last: { ...last, direction: 'sideways' } }, { ...full, last: { ...last, at: 'just now' } }, { ...full, last: { ...last, at: `${AT}${' '.repeat(40)}` } },
        { ...full, undo: null }, { ...full, undo: [] }, { ...full, undo: { day: TODAY } }, { ...full, undo: { day: 'x', id: 'b02' } }, { ...full, undo: { day: TODAY, id: 'b02', redone: 'yes' } },
      ]
      for (const value of bad) expect(parseProgress(value, TODAY, known), JSON.stringify(value)?.slice(0, 120)).toBeNull()
    })
  })

  it('reads the epoch', () => {
    expect(parseEpoch(undefined)).toEqual({ ok: true, epoch: null })
    expect(parseEpoch(null)).toEqual({ ok: true, epoch: null })
    expect(parseEpoch(3)).toEqual({ ok: true, epoch: 3 })
    for (const bad of [-1, 1.5, '3', {}]) expect(parseEpoch(bad)).toEqual({ ok: false })
  })
})

describe('/api/progress', () => {
  let t: TestDb
  let tokens: TokenMaker
  beforeAll(async () => {
    t = await startTestDb()
    tokens = await tokenMaker()
  })
  afterAll(() => t.stop())
  beforeEach(() => t.reset())

  const sam = { uid: 'uid-sam', email: 'sam@example.com', emailVerified: true }
  const alex = { uid: 'uid-alex' }
  const settings: Env = { FIREBASE_PROJECT_ID: TEST_PROJECT }
  let clock = NOW
  beforeEach(() => {
    clock = NOW
  })
  const api = (extra: Env = settings) =>
    caller(createApi({ buildings: TEST_BUILDINGS, knownIds: ['retired-tower'], now: () => clock, keys: tokens.keys }), { DB: t.db, HASH_SECRET: TEST_SECRET, ...extra })
  const as = async (user: { uid: string }) => bearer(await tokens.token(user, clock))
  const put = async (a: ReturnType<typeof api>, user: { uid: string }, state: GameState, epoch: number | null = null) =>
    a.request('PUT', '/api/progress', { progress: state, epoch }, await as(user))
  const get = async (a: ReturnType<typeof api>, user: { uid: string }) => (await a.request('GET', '/api/progress', undefined, await as(user))).data
  const rows = () => t.db.prepare('SELECT player_hash, state, epoch, updated FROM progress ORDER BY player_hash').all<{ player_hash: string; state: string | null; epoch: number; updated: number }>()

  it('needs a signed-in player', async () => {
    const a = api()
    const expired = bearer(await tokens.token(sam, NOW, { exp: Math.floor(NOW.getTime() / 1000) - 60 }))
    const tries = [
      await a.request('GET', '/api/progress'),
      await a.request('PUT', '/api/progress', { progress: progress(), epoch: null }),
      await a.request('DELETE', '/api/progress'),
      await a.request('GET', '/api/progress', undefined, expired),
      await a.request('PUT', '/api/progress', { progress: progress(), epoch: null }, { Authorization: 'Bearer uid-sam' }),
      await api({}).request('GET', '/api/progress', undefined, await as(sam)), // sign-in not set up on the server
    ]
    for (const res of tries) {
      expect(res.status).toBe(401)
      expect(res.data).toEqual({ error: 'sign-in-required' })
    }
    expect((await rows()).results).toEqual([])
  })

  it('refuses a save that is not sent as JSON', async () => {
    const handler = createApi({ buildings: TEST_BUILDINGS, now: () => clock, keys: tokens.keys })
    const res = await handler(
      new Request('https://curb-appeal.test/api/progress', {
        method: 'PUT',
        body: JSON.stringify({ progress: progress(), epoch: null }),
        headers: { 'Content-Type': 'text/plain', ...(await as(sam)) },
      }),
      { DB: t.db, HASH_SECRET: TEST_SECRET, ...settings },
      { waitUntil: () => {} },
    )
    expect(res.status).toBe(400)
    expect((await rows()).results).toEqual([])
  })

  it('has nothing for an account that has never saved', async () => {
    expect(await get(api(), sam)).toEqual({ progress: null, epoch: 0 })
  })

  it('saves a game and gives it back, under a hash of the account', async () => {
    const a = api()
    const state = progress({ seenToday: ['b01', 'b02'], swipesToday: 2, approvedToday: ['b01'], matches: [match('b01'), match('retired-tower')], totals: { approved: 5, denied: 9 }, streak: { count: 2, lastDay: TODAY } })
    const res = await put(a, sam, state)
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    expect(res.data).toEqual({ progress: state, epoch: 0, replaced: false })
    expect(await get(a, sam)).toEqual({ progress: state, epoch: 0 })

    const [row] = (await rows()).results
    expect(row.player_hash).toBe(await playerHash(TEST_SECRET, 'account', 'uid-sam'))
    expect(JSON.stringify(row)).not.toMatch(/uid-sam|sam@example\.com/)
    expect(row.updated).toBe(Math.floor(NOW.getTime() / 1000))
  })

  it('keeps accounts apart', async () => {
    const a = api()
    await put(a, sam, progress({ matches: [match('b01')] }))
    await put(a, alex, progress({ matches: [match('b02')] }))
    expect(((await get(a, sam)) as { progress: GameState }).progress.matches).toEqual([match('b01')])
    expect(((await get(a, alex)) as { progress: GameState }).progress.matches).toEqual([match('b02')])
  })

  it('merges a second device into the first', async () => {
    const a = api()
    await put(a, sam, progress({
      seenToday: ['b01', 'b02'], approvedToday: ['b01'], lastSeen: { b02: TODAY },
      matches: [match('b01', '2026-12-12T19:00:00.000Z')], totals: { approved: 4, denied: 6 }, streak: { count: 3, lastDay: '2026-12-11' },
    }))
    const res = await put(a, sam, progress({
      seenToday: ['b02', 'b03'], approvedToday: ['b03'], lastSeen: { b02: TODAY, b07: '2026-12-01' },
      matches: [match('b05', '2026-12-01T10:00:00.000Z'), match('b01', '2026-12-12T19:30:00.000Z')], totals: { approved: 9, denied: 2 }, streak: { count: 1, lastDay: TODAY },
    }))
    expect(res.data).toEqual({
      epoch: 0,
      replaced: false,
      progress: {
        version: 1,
        day: TODAY,
        swipesToday: 3,
        seenToday: ['b01', 'b02', 'b03'],
        approvedToday: ['b01', 'b03'],
        lastSeen: { b02: TODAY, b07: '2026-12-01' },
        matches: [match('b05', '2026-12-01T10:00:00.000Z'), match('b01', '2026-12-12T19:00:00.000Z')],
        totals: { approved: 9, denied: 6 },
        streak: { count: 1, lastDay: TODAY, best: 3 },
      },
    })
    expect(await get(a, sam)).toEqual({ progress: (res.data as { progress: GameState }).progress, epoch: 0 })
  })

  it("never lets two devices add up to more than a day's limits", async () => {
    const a = api()
    const ids = (from: number, n: number) => Array.from({ length: n }, (_, i) => `b${String(from + i).padStart(2, '0')}`)
    await put(a, sam, progress({ seenToday: ids(1, 30), approvedToday: ids(1, 8) }))
    const res = await put(a, sam, progress({ seenToday: ids(31, 30), approvedToday: ids(31, 8) }))
    const merged = (res.data as { progress: GameState }).progress
    expect(merged.approvedToday).toHaveLength(10)
    expect(merged.seenToday).toHaveLength(40)
    expect(merged.swipesToday).toBe(40)
  })

  it('writes nothing when a save changes nothing', async () => {
    const a = api()
    const state = progress({ swipesToday: 1, seenToday: ['b01'], approvedToday: ['b01'], matches: [match('b01')], totals: { approved: 1, denied: 0 } })
    await put(a, sam, state)
    clock = new Date(NOW.getTime() + 60_000)
    expect((await put(a, sam, state)).data).toEqual({ progress: state, epoch: 0, replaced: false })
    expect((await rows()).results[0].updated).toBe(Math.floor(NOW.getTime() / 1000))
  })

  it("starts a new day from the later of the two devices' dates", async () => {
    const a = api()
    // A phone a day ahead (east of San Diego) saved first.
    await put(a, sam, progress({ day: '2026-12-13', seenToday: ['b01'], approvedToday: ['b01'], matches: [match('b01')] }))
    const behind = await put(a, sam, progress({ day: TODAY, seenToday: ['b02', 'b03'], approvedToday: [], matches: [match('b09')] }))
    expect((behind.data as { progress: GameState }).progress).toMatchObject({ day: '2026-12-13', seenToday: ['b01'], matches: [match('b01'), match('b09')] })

    // The next San Diego day: yesterday's lists are gone, the matches stay.
    clock = new Date('2026-12-14T20:00:00Z')
    const next = await put(a, sam, progress({ day: '2026-12-14', seenToday: ['b04'], approvedToday: [] }))
    expect((next.data as { progress: GameState }).progress).toMatchObject({ day: '2026-12-14', seenToday: ['b04'], approvedToday: [], matches: [match('b01'), match('b09')] })
  })

  describe('after a reset', () => {
    it('is empty, and the epoch has moved on', async () => {
      const a = api()
      await put(a, sam, progress({ matches: [match('b01')] }))
      const res = await a.request('DELETE', '/api/progress', undefined, await as(sam))
      expect([res.status, res.data]).toEqual([200, { progress: null, epoch: 1 }])
      expect(await get(a, sam)).toEqual({ progress: null, epoch: 1 })
      expect((await rows()).results[0]).toMatchObject({ state: null, epoch: 1 })
      expect((await a.request('DELETE', '/api/progress', undefined, await as(sam))).data).toEqual({ progress: null, epoch: 2 })
    })

    it('works for an account that never saved', async () => {
      expect((await api().request('DELETE', '/api/progress', undefined, await as(alex))).data).toEqual({ progress: null, epoch: 1 })
    })

    it("another device's old copy is thrown away, not merged back", async () => {
      const a = api()
      const old = progress({ matches: [match('b01'), match('b02')], totals: { approved: 20, denied: 30 } })
      await put(a, sam, old)
      await a.request('DELETE', '/api/progress', undefined, await as(sam))

      // The laptop last synced at epoch 0 and still has the old portfolio.
      expect((await put(a, sam, old, 0)).data).toEqual({ progress: null, epoch: 1, replaced: true })
      expect(await get(a, sam)).toEqual({ progress: null, epoch: 1 })

      // Once it has caught up, its new swipes are saved as usual.
      const fresh = progress({ swipesToday: 1, seenToday: ['b03'], approvedToday: ['b03'], matches: [match('b03', '2026-12-12T19:59:00.000Z')], totals: { approved: 1, denied: 0 } })
      expect((await put(a, sam, fresh, 1)).data).toEqual({ progress: fresh, epoch: 1, replaced: false })
    })

    it('a device signing in for the first time still brings its own progress', async () => {
      const a = api()
      await a.request('DELETE', '/api/progress', undefined, await as(sam))
      const mine = progress({ matches: [match('b07')] })
      expect((await put(a, sam, mine, null)).data).toEqual({ progress: mine, epoch: 1, replaced: false })
    })

    it('leaves the anonymous swipe counts alone', async () => {
      const a = api()
      await a.request('POST', '/api/swipes', { device: DEVICE_A, events: [{ building: 'b01', direction: 'approve', matched: true, day: TODAY }] }, await as(sam))
      await a.request('DELETE', '/api/progress', undefined, await as(sam))
      expect(await t.db.prepare('SELECT approvals FROM daily_totals').first()).toEqual({ approvals: 1 })
      // And the day's limit isn't handed back: the same building still can't be counted twice.
      const again = await a.request('POST', '/api/swipes', { device: DEVICE_A, events: [{ building: 'b01', direction: 'approve', matched: true, day: TODAY }] }, await as(sam))
      expect(again.data).toEqual({ accepted: 0 })
    })
  })

  describe('the dating profile', () => {
    const EARLY = '2026-12-10T08:00:00.000Z'
    const LATE = '2026-12-12T08:00:00.000Z'
    const picks = {
      version: 1,
      avatar: 'trolley',
      answers: [{ prompt: 'ideal-neighborhood', answer: 'trolley-line' }, { prompt: 'dealbreaker', answer: 'blank-walls' }, { prompt: 'love-language', answer: 'bike-lanes' }],
      lookingFor: { types: ['mixed-use'], heights: ['mid'], stages: [], extras: [] },
    }
    const profile = (updatedAt: string, extra: Record<string, unknown> = {}) => ({ ...picks, ...extra, updatedAt })
    const save = async (a: ReturnType<typeof api>, user: { uid: string }, record: unknown, epoch: number | null = null) =>
      a.request('PUT', '/api/progress', { progress: progress(), epoch, profile: record }, await as(user))
    const stored = () => t.db.prepare('SELECT player_hash, record, updated_at FROM profiles ORDER BY player_hash').all<{ player_hash: string; record: string; updated_at: string }>()

    it('is saved with the game and comes back on another device', async () => {
      const a = api()
      const res = await save(a, sam, profile(EARLY))
      expect([res.status, res.data]).toEqual([200, { progress: progress(), epoch: 0, replaced: false, profile: profile(EARLY) }])
      expect(await get(a, sam)).toEqual({ progress: progress(), epoch: 0, profile: profile(EARLY) })
      // A second device with no profile of its own says nothing and is told about this one.
      expect((await put(a, sam, progress())).data).toEqual({ progress: progress(), epoch: 0, replaced: false, profile: profile(EARLY) })
    })

    it('stores only what was picked from lists, under a hash of the account: no name, nothing extra', async () => {
      const a = api()
      await save(a, sam, profile(EARLY, { name: 'Sam Example', email: 'sam@example.com', bio: 'typed by hand' }))
      const [row] = (await stored()).results
      expect(row.player_hash).toBe(await playerHash(TEST_SECRET, 'account', 'uid-sam'))
      expect(JSON.parse(row.record)).toEqual(profile(EARLY))
      expect(row.updated_at).toBe(EARLY)
      expect(JSON.stringify(row)).not.toMatch(/Sam Example|sam@example\.com|typed by hand|uid-sam/)
      expect(JSON.stringify(await get(a, sam))).not.toMatch(/Sam Example|typed by hand/)
    })

    it('the newer edit wins, whichever device saves last', async () => {
      const a = api()
      await save(a, sam, profile(LATE, { avatar: 'sun' }))
      // The other device's older edit loses and is told what won.
      expect((await save(a, sam, profile(EARLY))).data.profile).toEqual(profile(LATE, { avatar: 'sun' }))
      // The same time changes nothing.
      expect((await save(a, sam, profile(LATE))).data.profile).toEqual(profile(LATE, { avatar: 'sun' }))
      clock = new Date('2026-12-13T20:00:00Z')
      const newest = profile('2026-12-13T08:00:00.000Z', { avatar: 'crane' })
      const state = progress({ day: '2026-12-13' })
      expect((await a.request('PUT', '/api/progress', { progress: state, epoch: 0, profile: newest }, await as(sam))).data.profile).toEqual(newest)
      expect((await stored()).results).toHaveLength(1)
    })

    it('a deletion is an edit like any other', async () => {
      const a = api()
      await save(a, sam, profile(EARLY))
      // Deleted before the profile was last edited: the profile stays.
      expect((await save(a, sam, { deleted: true, updatedAt: '2026-12-09T08:00:00.000Z' })).data.profile).toEqual(profile(EARLY))
      // Deleted since: it goes, on every device.
      expect((await save(a, sam, { deleted: true, updatedAt: LATE })).data.profile).toEqual({ deleted: true, updatedAt: LATE })
      expect((await get(a, sam)).profile).toEqual({ deleted: true, updatedAt: LATE })
      // The other device's old copy doesn't bring it back.
      expect((await save(a, sam, profile(EARLY))).data.profile).toEqual({ deleted: true, updatedAt: LATE })
    })

    it("pulls a time in the future back to now, so a wrong clock can't win forever", async () => {
      const a = api()
      expect((await save(a, sam, profile('2031-01-01T00:00:00.000Z'))).data.profile).toEqual(profile(NOW.toISOString()))
      clock = new Date(NOW.getTime() + 60_000)
      const fixed = profile(clock.toISOString(), { avatar: 'sun' })
      expect((await save(a, sam, fixed, 0)).data.profile).toEqual(fixed)
    })

    it('is left alone by a reset, and by a device whose game is thrown away', async () => {
      const a = api()
      await save(a, sam, profile(EARLY))
      expect((await a.request('DELETE', '/api/progress', undefined, await as(sam))).data).toEqual({ progress: null, epoch: 1 })
      expect(await get(a, sam)).toEqual({ progress: null, epoch: 1, profile: profile(EARLY) })
      // A device that is behind loses its game, but its newer profile edit still counts.
      const res = await save(a, sam, profile(LATE, { avatar: 'sun' }), 0)
      expect(res.data).toEqual({ progress: null, epoch: 1, replaced: true, profile: profile(LATE, { avatar: 'sun' }) })
    })

    it('keeps accounts apart', async () => {
      const a = api()
      await save(a, sam, profile(EARLY))
      expect(await get(a, alex)).toEqual({ progress: null, epoch: 0 })
      await save(a, alex, profile(LATE, { avatar: 'sun' }))
      expect((await get(a, sam)).profile).toEqual(profile(EARLY))
      expect((await stored()).results).toHaveLength(2)
    })

    it("refuses a save whose profile doesn't check out, and stores none of it", async () => {
      const a = api()
      for (const bad of ['profile', 7, [], {}, picks, profile('soon'), profile(EARLY, { avatar: 'dragon' }), profile(EARLY, { answers: [{ prompt: 'dealbreaker', answer: 'my own words' }] }), { deleted: 'yes', updatedAt: EARLY }]) {
        const res = await save(a, sam, bad)
        expect([res.status, res.data]).toEqual([400, { error: 'bad-request' }])
      }
      expect((await stored()).results).toEqual([])
      expect((await rows()).results).toEqual([])
    })
  })

  it('refuses bodies that are not a save', async () => {
    const a = api()
    const headers = await as(sam)
    const send = (body: unknown) => a.request('PUT', '/api/progress', body, headers)
    expect((await send('not json')).status).toBe(400)
    expect((await send(null)).status).toBe(400)
    expect((await send({ epoch: 0 })).status).toBe(400)
    expect((await send({ progress: progress({ day: '2020-01-01' }), epoch: 0 })).status).toBe(400)
    expect((await send({ progress: progress(), epoch: 'zero' })).status).toBe(400)
    expect((await send({ progress: progress(), epoch: null, padding: 'x'.repeat(MAX_PROGRESS_BYTES) })).status).toBe(413)
    expect((await rows()).results).toEqual([])
  })

  it('takes GET, PUT and DELETE only', async () => {
    const res = await api().request('POST', '/api/progress', {}, await as(sam))
    expect([res.status, res.headers.get('allow')]).toEqual([405, 'GET, PUT, DELETE'])
  })
})

describe('swipes from a signed-in player', () => {
  let t: TestDb
  let tokens: TokenMaker
  beforeAll(async () => {
    t = await startTestDb()
    tokens = await tokenMaker()
  })
  afterAll(() => t.stop())
  beforeEach(() => t.reset())

  const api = (extra: Env = { FIREBASE_PROJECT_ID: TEST_PROJECT }) =>
    caller(createApi({ buildings: TEST_BUILDINGS, now: () => NOW, keys: tokens.keys }), { DB: t.db, HASH_SECRET: TEST_SECRET, ...extra })
  const events = (from: number, n: number, direction = 'approve') =>
    Array.from({ length: n }, (_, i) => ({ building: `b${String(from + i).padStart(2, '0')}`, direction, matched: false, day: TODAY }))
  const players = async () => (await t.db.prepare('SELECT DISTINCT player_hash FROM swipes ORDER BY player_hash').all<{ player_hash: string }>()).results.map((r) => r.player_hash)

  it('count once per account, across devices', async () => {
    const a = api()
    const sam = bearer(await tokens.token({ uid: 'uid-sam' }, NOW))
    expect((await a.request('POST', '/api/swipes', { device: DEVICE_A, events: events(1, 6) }, sam)).data).toEqual({ accepted: 6 })
    // The same account on a laptop: one repeat, then the account's ten approvals run out.
    expect((await a.request('POST', '/api/swipes', { device: DEVICE_B, events: events(6, 8) }, sam)).data).toEqual({ accepted: 4 })
    expect(await players()).toEqual([await playerHash(TEST_SECRET, 'account', 'uid-sam')])
  })

  it('are kept apart from the same device signed out, and from other accounts', async () => {
    const a = api()
    const body = { device: DEVICE_A, events: events(1, 1) }
    expect((await a.request('POST', '/api/swipes', body)).data).toEqual({ accepted: 1 })
    expect((await a.request('POST', '/api/swipes', body, bearer(await tokens.token({ uid: 'uid-sam' }, NOW)))).data).toEqual({ accepted: 1 })
    expect((await a.request('POST', '/api/swipes', body, bearer(await tokens.token({ uid: 'uid-alex' }, NOW)))).data).toEqual({ accepted: 1 })
    expect(await players()).toEqual([
      await playerHash(TEST_SECRET, 'account', 'uid-alex'),
      await playerHash(TEST_SECRET, 'account', 'uid-sam'),
      await playerHash(TEST_SECRET, 'device', DEVICE_A),
    ].sort())
  })

  it('still count, by device, when the token is no good or sign-in is not set up', async () => {
    const stale = bearer(await tokens.token({ uid: 'uid-sam' }, NOW, { exp: Math.floor(NOW.getTime() / 1000) - 60 }))
    expect((await api().request('POST', '/api/swipes', { device: DEVICE_A, events: events(1, 1) }, stale)).data).toEqual({ accepted: 1 })
    const good = bearer(await tokens.token({ uid: 'uid-sam' }, NOW))
    expect((await api({}).request('POST', '/api/swipes', { device: DEVICE_A, events: events(2, 1) }, good)).data).toEqual({ accepted: 1 })
    expect(await players()).toEqual([await playerHash(TEST_SECRET, 'device', DEVICE_A)])
  })
})
