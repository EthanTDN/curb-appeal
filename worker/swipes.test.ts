// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { DAILY_APPROVALS, DAILY_SEEN } from '../src/game/game'
import { createApi } from './api'
import { playerHash } from './hash'
import { MAX_BODY_BYTES, MAX_EVENTS_PER_REQUEST, RAW_SWIPE_DAYS, cleaner, parseSwipes } from './swipes'
import { DEVICE_A, DEVICE_B, TEST_BUILDINGS, TEST_SECRET, caller, startTestDb, type TestDb } from './testDb'
import { addDays } from './time'

const NOW = new Date('2026-12-12T20:00:00Z') // noon in San Diego
const TODAY = '2026-12-12'
const ids = TEST_BUILDINGS.map((b) => b.id)

const event = (building: string, direction = 'deny', extra: Record<string, unknown> = {}) => ({ building, direction, matched: false, day: TODAY, ...extra })

let t: TestDb
beforeAll(async () => {
  t = await startTestDb()
})
afterAll(() => t.stop())
beforeEach(() => t.reset())

function start(now: Date = NOW, env: Record<string, unknown> = {}) {
  return caller(createApi({ buildings: TEST_BUILDINGS, now: () => now }), { DB: t.db, HASH_SECRET: TEST_SECRET, ...env })
}

const count = async (sql: string, ...args: unknown[]) => (await t.db.prepare(sql).bind(...args).first<{ n: number }>())!.n
const totals = (building: string, day = TODAY) =>
  t.db.prepare('SELECT approvals, denials, matches FROM daily_totals WHERE building_id = ?1 AND day = ?2').bind(building, day).first()

describe('parseSwipes', () => {
  const known = (id: string) => ids.includes(id)

  it('keeps good events and drops bad ones quietly', () => {
    const parsed = parseSwipes(
      {
        device: DEVICE_A,
        events: [
          event('b01', 'approve', { matched: true }),
          event('nope'), // not a building
          event('b02', 'maybe'), // not a direction
          event('b03', 'deny', { day: '2026-12-10' }), // too old
          event('b04', 'deny', { day: '2026-12-14' }), // too far ahead
          event('b05', 'deny', { day: 'yesterday' }),
          event('b06', 'deny', { day: '2026-12-11' }), // yesterday is fine: the phone was offline
          event('b07', 'deny', { day: '2026-12-13' }), // so is tomorrow: phones ahead of San Diego
          null,
          'b08',
          { building: 5, direction: 'deny', day: TODAY },
        ],
      },
      TODAY,
      known,
    )
    expect(parsed).toEqual({
      ok: true,
      device: DEVICE_A,
      events: [
        { building: 'b01', direction: 'approve', matched: true, day: TODAY },
        { building: 'b06', direction: 'deny', matched: false, day: '2026-12-11' },
        { building: 'b07', direction: 'deny', matched: false, day: '2026-12-13' },
      ],
    })
  })

  it('only an approval can be a match', () => {
    const parsed = parseSwipes({ device: DEVICE_A, events: [event('b01', 'deny', { matched: true }), event('b02', 'approve', { matched: 'yes' })] }, TODAY, known)
    expect(parsed.ok && parsed.events.map((e) => e.matched)).toEqual([false, false])
  })

  it('refuses a body that is the wrong shape', () => {
    const many = Array.from({ length: MAX_EVENTS_PER_REQUEST + 1 }, () => event('b01'))
    for (const bad of [null, [], 'hi', 7, {}, { device: DEVICE_A }, { events: [] }, { device: 'short', events: [] }, { device: `${DEVICE_A}!`, events: [] }, { device: 12345678901234567, events: [] }, { device: DEVICE_A, events: {} }, { device: DEVICE_A, events: many }]) {
      expect(parseSwipes(bad, TODAY, known)).toEqual({ ok: false })
    }
    expect(parseSwipes({ device: DEVICE_A, events: many.slice(1) }, TODAY, known).ok).toBe(true)
  })
})

describe('POST /api/swipes', () => {
  it('counts approvals, denials and matches', async () => {
    const api = start()
    const res = await api.request('POST', '/api/swipes', {
      device: DEVICE_A,
      events: [event('b01', 'approve', { matched: true }), event('b02', 'approve'), event('b03', 'deny')],
    })
    expect(res.status).toBe(200)
    expect(res.data).toEqual({ accepted: 3 })
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await totals('b01')).toEqual({ approvals: 1, denials: 0, matches: 1 })
    expect(await totals('b02')).toEqual({ approvals: 1, denials: 0, matches: 0 })
    expect(await totals('b03')).toEqual({ approvals: 0, denials: 1, matches: 0 })

    await start().request('POST', '/api/swipes', { device: DEVICE_B, events: [event('b01', 'deny'), event('b03', 'deny')] })
    expect(await totals('b01')).toEqual({ approvals: 1, denials: 1, matches: 1 })
    expect(await totals('b03')).toEqual({ approvals: 0, denials: 2, matches: 0 })
  })

  it('is safe to repeat: a retry never counts twice', async () => {
    const api = start()
    const body = { device: DEVICE_A, events: [event('b01', 'approve'), event('b02', 'deny')] }
    expect((await api.request('POST', '/api/swipes', body)).data).toEqual({ accepted: 2 })
    expect((await api.request('POST', '/api/swipes', body)).data).toEqual({ accepted: 0 })
    expect(await totals('b01')).toEqual({ approvals: 1, denials: 0, matches: 0 })
    expect(await totals('b02')).toEqual({ approvals: 0, denials: 1, matches: 0 })
    expect(await count('SELECT COUNT(*) n FROM swipes')).toBe(2)
  })

  describe('second thoughts: an approval replaces the same day\'s denial', () => {
    it('moves the count from denials to approvals, once', async () => {
      const api = start()
      await api.request('POST', '/api/swipes', { device: DEVICE_A, events: [event('b01'), event('b02')] })
      const again = { device: DEVICE_A, events: [event('b02', 'approve', { matched: true })] }
      expect((await api.request('POST', '/api/swipes', again)).data).toEqual({ accepted: 1 })
      expect(await totals('b02')).toEqual({ approvals: 1, denials: 0, matches: 1 })
      expect(await totals('b01')).toEqual({ approvals: 0, denials: 1, matches: 0 })
      // Still one swipe for that building, and a retry changes nothing.
      expect(await count('SELECT COUNT(*) n FROM swipes')).toBe(2)
      expect((await api.request('POST', '/api/swipes', again)).data).toEqual({ accepted: 0 })
      expect(await totals('b02')).toEqual({ approvals: 1, denials: 0, matches: 1 })
    })

    it('never goes the other way: an approval can\'t be taken back', async () => {
      const api = start()
      await api.request('POST', '/api/swipes', { device: DEVICE_A, events: [event('b01', 'approve', { matched: true })] })
      expect((await api.request('POST', '/api/swipes', { device: DEVICE_A, events: [event('b01', 'deny')] })).data).toEqual({ accepted: 0 })
      // Nor can it be sent again to try for a match.
      await api.request('POST', '/api/swipes', { device: DEVICE_A, events: [event('b02', 'approve')] })
      expect((await api.request('POST', '/api/swipes', { device: DEVICE_A, events: [event('b02', 'approve', { matched: true })] })).data).toEqual({ accepted: 0 })
      expect(await totals('b01')).toEqual({ approvals: 1, denials: 0, matches: 1 })
      expect(await totals('b02')).toEqual({ approvals: 1, denials: 0, matches: 0 })
    })

    it('only counts on the day of the denial', async () => {
      await start().request('POST', '/api/swipes', { device: DEVICE_A, events: [event('b01')] })
      const tomorrow = start(new Date('2026-12-13T20:00:00Z'))
      await tomorrow.request('POST', '/api/swipes', { device: DEVICE_A, events: [event('b01', 'approve', { day: '2026-12-13' })] })
      expect(await totals('b01')).toEqual({ approvals: 0, denials: 1, matches: 0 })
      expect(await totals('b01', '2026-12-13')).toEqual({ approvals: 1, denials: 0, matches: 0 })
    })

    it(`still has to fit under the day's ${DAILY_APPROVALS} approvals`, async () => {
      const api = start()
      await api.request('POST', '/api/swipes', { device: DEVICE_A, events: [event('b20'), ...ids.slice(0, DAILY_APPROVALS).map((id) => event(id, 'approve'))] })
      expect((await api.request('POST', '/api/swipes', { device: DEVICE_A, events: [event('b20', 'approve')] })).data).toEqual({ accepted: 0 })
      expect(await totals('b20')).toEqual({ approvals: 0, denials: 1, matches: 0 })
      expect(await count(`SELECT COUNT(*) n FROM swipes WHERE direction = 'approve'`)).toBe(DAILY_APPROVALS)
    })

    it(`works after the day's ${DAILY_SEEN} buildings, because it doesn't add one`, async () => {
      const api = start()
      await api.request('POST', '/api/swipes', { device: DEVICE_A, events: ids.slice(0, DAILY_SEEN).map((id) => event(id)) })
      const last = ids[DAILY_SEEN - 1]
      const res = await api.request('POST', '/api/swipes', { device: DEVICE_A, events: [event(last, 'approve'), event('b60', 'approve')] })
      expect(res.data).toEqual({ accepted: 1 }) // b60 would be a 41st building
      expect(await totals(last)).toEqual({ approvals: 1, denials: 0, matches: 0 })
      expect(await count('SELECT COUNT(*) n FROM swipes')).toBe(DAILY_SEEN)
      expect(await count('SELECT SUM(approvals + denials) n FROM daily_totals')).toBe(DAILY_SEEN)
    })

    it('is one player\'s change of mind: another device\'s denial stays', async () => {
      const api = start()
      await api.request('POST', '/api/swipes', { device: DEVICE_A, events: [event('b01')] })
      await api.request('POST', '/api/swipes', { device: DEVICE_B, events: [event('b01')] })
      await api.request('POST', '/api/swipes', { device: DEVICE_A, events: [event('b01', 'approve')] })
      expect(await totals('b01')).toEqual({ approvals: 1, denials: 1, matches: 0 })
    })
  })

  it('drops events that fail a check and keeps the rest', async () => {
    const res = await start().request('POST', '/api/swipes', {
      device: DEVICE_A,
      events: [event('not-a-building'), event('b01', 'sideways'), event('b02', 'deny', { day: '2026-01-01' }), event('b03')],
    })
    expect(res.data).toEqual({ accepted: 1 })
    expect(await count('SELECT COUNT(*) n FROM swipes')).toBe(1)
  })

  it('accepts an empty batch', async () => {
    expect((await start().request('POST', '/api/swipes', { device: DEVICE_A, events: [] })).data).toEqual({ accepted: 0 })
  })

  it(`stores at most ${DAILY_SEEN} swipes a day per device, across requests`, async () => {
    const api = start()
    const first = await api.request('POST', '/api/swipes', { device: DEVICE_A, events: ids.slice(0, 30).map((id) => event(id)) })
    const second = await api.request('POST', '/api/swipes', { device: DEVICE_A, events: ids.slice(30, 60).map((id) => event(id)) })
    expect(first.data).toEqual({ accepted: 30 })
    expect(second.data).toEqual({ accepted: DAILY_SEEN - 30 })
    expect(await count('SELECT COUNT(*) n FROM swipes')).toBe(DAILY_SEEN)
    expect(await count('SELECT SUM(denials) n FROM daily_totals')).toBe(DAILY_SEEN)

    // Another device still has its own limit.
    expect((await api.request('POST', '/api/swipes', { device: DEVICE_B, events: [event('b60')] })).data).toEqual({ accepted: 1 })
  })

  it(`stores at most ${DAILY_APPROVALS} approvals a day, while denials still count`, async () => {
    const api = start()
    const res = await api.request('POST', '/api/swipes', {
      device: DEVICE_A,
      events: [...ids.slice(0, DAILY_APPROVALS + 3).map((id) => event(id, 'approve')), event('b20', 'deny')],
    })
    expect(res.data).toEqual({ accepted: DAILY_APPROVALS + 1 })
    expect(await count(`SELECT COUNT(*) n FROM swipes WHERE direction = 'approve'`)).toBe(DAILY_APPROVALS)
    expect(await count('SELECT SUM(approvals) n FROM daily_totals')).toBe(DAILY_APPROVALS)
    expect(await totals('b20')).toEqual({ approvals: 0, denials: 1, matches: 0 })
  })

  it('holds the limits when two requests arrive at once', async () => {
    const api = start()
    await Promise.all([
      api.request('POST', '/api/swipes', { device: DEVICE_A, events: ids.slice(0, 30).map((id) => event(id, 'approve')) }),
      api.request('POST', '/api/swipes', { device: DEVICE_A, events: ids.slice(30, 60).map((id) => event(id, 'approve')) }),
      api.request('POST', '/api/swipes', { device: DEVICE_A, events: ids.slice(15, 45).map((id) => event(id)) }),
    ])
    expect(await count('SELECT COUNT(*) n FROM swipes')).toBeLessThanOrEqual(DAILY_SEEN)
    expect(await count(`SELECT COUNT(*) n FROM swipes WHERE direction = 'approve'`)).toBe(DAILY_APPROVALS)
    expect(await count('SELECT SUM(approvals + denials) n FROM daily_totals')).toBe(await count('SELECT COUNT(*) n FROM swipes'))
  })

  it('gives each day its own limit', async () => {
    const all = (day: string) => ids.slice(0, 45).map((id) => event(id, 'deny', { day }))
    expect((await start().request('POST', '/api/swipes', { device: DEVICE_A, events: all(TODAY) })).data).toEqual({ accepted: DAILY_SEEN })
    const tomorrow = start(new Date('2026-12-13T20:00:00Z'))
    expect((await tomorrow.request('POST', '/api/swipes', { device: DEVICE_A, events: all('2026-12-13') })).data).toEqual({ accepted: DAILY_SEEN })
  })

  it('never stores the device id itself', async () => {
    await start().request('POST', '/api/swipes', { device: DEVICE_A, events: [event('b01')] })
    const row = await t.db.prepare('SELECT * FROM swipes').first<Record<string, unknown>>()
    expect(row!.player_hash).toBe(await playerHash(TEST_SECRET, 'device', DEVICE_A))
    expect(row!.player_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(row)).not.toContain(DEVICE_A)
    expect(Object.keys(row!).sort()).toEqual(['building_id', 'day', 'direction', 'matched', 'player_hash'])
  })

  it('hashes differently under a different secret, and for an account with the same id', async () => {
    const a = await playerHash(TEST_SECRET, 'device', DEVICE_A)
    expect(await playerHash('another-secret-0123456789', 'device', DEVICE_A)).not.toBe(a)
    expect(await playerHash(TEST_SECRET, 'account', DEVICE_A)).not.toBe(a)
    expect(await playerHash(TEST_SECRET, 'device', DEVICE_B)).not.toBe(a)
    expect(await playerHash(TEST_SECRET, 'device', DEVICE_A)).toBe(a)
  })

  it('refuses malformed requests', async () => {
    const api = start()
    expect((await api.request('POST', '/api/swipes', 'not json')).status).toBe(400)
    expect((await api.request('POST', '/api/swipes', { device: 'x', events: [] })).status).toBe(400)
    expect((await api.request('POST', '/api/swipes', { device: DEVICE_A })).status).toBe(400)
    expect((await api.request('POST', '/api/swipes')).status).toBe(400)
    const many = Array.from({ length: MAX_EVENTS_PER_REQUEST + 1 }, (_, i) => event(ids[i % ids.length]))
    expect((await api.request('POST', '/api/swipes', { device: DEVICE_A, events: many })).status).toBe(400)
    expect(await count('SELECT COUNT(*) n FROM swipes')).toBe(0)
  })

  it('refuses a body over the size limit, whatever its Content-Length says', async () => {
    const api = start()
    const big = JSON.stringify({ device: DEVICE_A, events: [], padding: 'x'.repeat(MAX_BODY_BYTES) })
    expect((await api.request('POST', '/api/swipes', big)).status).toBe(413)
    expect((await api.request('POST', '/api/swipes', big, { 'Content-Length': '10' })).status).toBe(413)
  })

  it('refuses a body that is not sent as JSON, so another site can\'t post swipes through its visitors', async () => {
    // A page on any other site can send a "simple" cross-site POST (text/plain, a form, or
    // fetch with mode: 'no-cors') without the browser asking this server first. Each visitor
    // would add swipes under a made-up device from their own address, which no rate limit by
    // address could stop. application/json makes the browser ask first, and the answer is no.
    const api = createApi({ buildings: TEST_BUILDINGS, now: () => NOW })
    const env = { DB: t.db, HASH_SECRET: TEST_SECRET }
    const ctx = { waitUntil: () => {} }
    const body = JSON.stringify({ device: DEVICE_A, events: [event('b01', 'approve')] })
    for (const type of ['text/plain', 'text/plain;charset=UTF-8', 'application/x-www-form-urlencoded', 'multipart/form-data; boundary=x', null]) {
      const headers: Record<string, string> = type ? { 'Content-Type': type } : {}
      const res = await api(new Request('https://curb-appeal.test/api/swipes', { method: 'POST', body, headers }), env, ctx)
      expect(res.status, String(type)).toBe(400)
    }
    expect(await count('SELECT COUNT(*) n FROM swipes')).toBe(0)
    const json = await api(new Request('https://curb-appeal.test/api/swipes', { method: 'POST', body, headers: { 'Content-Type': 'application/json; charset=utf-8' } }), env, ctx)
    expect(await json.json()).toEqual({ accepted: 1 })
  })

  it('answers 404 and 405 for anything else', async () => {
    const api = start()
    expect((await api.request('GET', '/api/nope')).status).toBe(404)
    expect((await api.request('POST', '/api')).status).toBe(404)
    const get = await api.request('GET', '/api/swipes')
    expect(get.status).toBe(405)
    expect(get.headers.get('allow')).toBe('POST')
    expect((await api.request('POST', '/api/swipes/', { device: DEVICE_A, events: [] })).status).toBe(200)
  })

  it('stores nothing until it has a database and a real secret', async () => {
    const body = { device: DEVICE_A, events: [event('b01')] }
    const api = createApi({ buildings: TEST_BUILDINGS, now: () => NOW })
    expect((await caller(api, {}).request('POST', '/api/swipes', body)).status).toBe(503)
    expect((await caller(api, { DB: t.db }).request('POST', '/api/swipes', body)).status).toBe(503)
    expect((await caller(api, { DB: t.db, HASH_SECRET: 'changeme' }).request('POST', '/api/swipes', body)).status).toBe(503)
    expect((await caller(api, { HASH_SECRET: TEST_SECRET }).request('POST', '/api/swipes', body)).data).toEqual({ error: 'not-configured' })
    const tables = await t.db.prepare(`SELECT COUNT(*) n FROM sqlite_master WHERE name = 'swipes'`).first<{ n: number }>()
    expect(tables!.n).toBe(0)
  })

  it('creates its own tables on a brand-new database', async () => {
    expect(await count(`SELECT COUNT(*) n FROM sqlite_master WHERE name IN ('swipes', 'daily_totals', 'meta', 'cache')`)).toBe(0)
    await start().request('POST', '/api/swipes', { device: DEVICE_A, events: [] })
    expect(await count(`SELECT COUNT(*) n FROM sqlite_master WHERE name IN ('swipes', 'daily_totals', 'meta', 'cache')`)).toBe(4)
    // A second Worker starting against the same database changes nothing.
    await start().request('POST', '/api/swipes', { device: DEVICE_A, events: [event('b01')] })
    expect(await count('SELECT COUNT(*) n FROM swipes')).toBe(1)
  })
})

describe('cleanup', () => {
  const old = addDays(TODAY, -RAW_SWIPE_DAYS - 1)
  const edge = addDays(TODAY, -RAW_SWIPE_DAYS)

  async function seedOld() {
    await start().request('POST', '/api/swipes', { device: DEVICE_A, events: [] }) // creates the tables
    await t.db.batch([
      t.db.prepare(`INSERT INTO swipes VALUES ('p', ?1, 'b01', 'approve', 0)`).bind(old),
      t.db.prepare(`INSERT INTO swipes VALUES ('p', ?1, 'b01', 'deny', 0)`).bind(edge),
      t.db.prepare(`INSERT INTO cache VALUES ('stale', '{}', 1)`),
      t.db.prepare(`INSERT INTO cache VALUES ('fresh', '{}', 99999999999)`),
      t.db.prepare(`DELETE FROM meta`),
    ])
  }

  it(`deletes raw swipes older than ${RAW_SWIPE_DAYS} days after the first request of the day, and keeps the totals`, async () => {
    await seedOld()
    const api = start()
    await api.request('POST', '/api/swipes', { device: DEVICE_A, events: [event('b02')] })
    await api.settled()
    const days = await t.db.prepare('SELECT day FROM swipes ORDER BY day').all<{ day: string }>()
    expect(days.results.map((r) => r.day)).toEqual([edge, TODAY])
    expect(await totals('b01', old)).toEqual({ approvals: 1, denials: 0, matches: 0 })
    expect((await t.db.prepare('SELECT key FROM cache').all<{ key: string }>()).results).toEqual([{ key: 'fresh' }])
  })

  it('runs once a day, however many Workers are running', async () => {
    await seedOld()
    const seconds = Math.floor(NOW.getTime() / 1000)
    const first = cleaner()
    const second = cleaner()
    expect(await first(t.db, TODAY, seconds)).toBe(true)
    expect(await first(t.db, TODAY, seconds)).toBe(false)
    expect(await second(t.db, TODAY, seconds)).toBe(false)
    expect(await second(t.db, addDays(TODAY, 1), seconds)).toBe(true)
    // A Worker whose clock is still on yesterday doesn't undo the claim.
    expect(await cleaner()(t.db, TODAY, seconds)).toBe(false)
  })
})
