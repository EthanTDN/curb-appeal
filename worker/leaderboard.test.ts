// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApi } from './api'
import { SCHEMA } from './db'
import { MIN_SWIPES, SMOOTHING, TOP_BUILDINGS, TOP_NEIGHBORHOODS, TTL_SECONDS, boards, parseQuery, periodRange, rankTop, score, type Tally } from './leaderboard'
import { TEST_BUILDINGS, TEST_SECRET, caller, startTestDb, type TestDb } from './testDb'

const TODAY = '2026-12-12' // a Saturday
const NOON = '2026-12-12T20:00:00Z'

describe('periodRange', () => {
  it('weeks run Monday to Sunday', () => {
    expect(periodRange('week', 'current', TODAY)).toEqual({ from: '2026-12-07', to: '2026-12-13' })
    expect(periodRange('week', 'previous', TODAY)).toEqual({ from: '2026-11-30', to: '2026-12-06' })
  })

  it('months are calendar months', () => {
    expect(periodRange('month', 'current', TODAY)).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(periodRange('month', 'previous', TODAY)).toEqual({ from: '2026-11-01', to: '2026-11-30' })
    expect(periodRange('month', 'previous', '2027-01-15')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(periodRange('month', 'previous', '2028-03-31')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })

  it('all time has no start', () => {
    expect(periodRange('all', 'current', TODAY)).toEqual({ from: null, to: TODAY })
  })
})

describe('parseQuery', () => {
  const q = (s: string) => parseQuery(new URLSearchParams(s))

  it('defaults to this week', () => {
    expect(q('')).toEqual({ ok: true, period: 'week', which: 'current' })
  })

  it('reads period and which', () => {
    expect(q('period=month&which=previous')).toEqual({ ok: true, period: 'month', which: 'previous' })
    expect(q('period=all&which=previous')).toEqual({ ok: true, period: 'all', which: 'current' })
  })

  it('refuses anything else', () => {
    expect(q('period=year')).toEqual({ ok: false })
    expect(q('which=next')).toEqual({ ok: false })
    expect(q('period=')).toEqual({ ok: false })
  })
})

describe('score and rankTop', () => {
  it("one lucky swipe doesn't outrank a proven favourite", () => {
    const average = 0.25
    expect(score({ approvals: 1, swipes: 1 }, average)).toBeLessThan(score({ approvals: 400, swipes: 500 }, average))
    expect(score({ approvals: 0, swipes: 0 }, average)).toBe(average)
    expect(score({ approvals: 10, swipes: 20 }, average)).toBeCloseTo((10 + SMOOTHING * average) / (20 + SMOOTHING))
  })

  it(`leaves out anything with fewer than ${MIN_SWIPES} swipes`, () => {
    const tallies = new Map<string, Tally>([
      ['few', { approvals: MIN_SWIPES - 1, swipes: MIN_SWIPES - 1 }],
      ['enough', { approvals: 5, swipes: MIN_SWIPES }],
    ])
    expect(rankTop(tallies, 0.25, 10).map((r) => r.key)).toEqual(['enough'])
  })

  it('orders by score, then approvals, then name, and keeps only the top', () => {
    const tallies = new Map<string, Tally>([
      ['c', { approvals: 10, swipes: 40 }],
      ['a', { approvals: 30, swipes: 40 }],
      ['b', { approvals: 30, swipes: 40 }],
      ['d', { approvals: 60, swipes: 80 }],
      ['e', { approvals: 1, swipes: 100 }],
    ])
    const ranked = rankTop(tallies, 0.5, 4)
    expect(ranked.map((r) => r.key)).toEqual(['d', 'a', 'b', 'c'])
    expect(ranked[0]).toEqual({ key: 'd', approvals: 60, score: 0.735 })
  })

  it('favourites only: leaves out anything approved less often than average, or never', () => {
    const tallies = new Map<string, Tally>([
      ['above', { approvals: 30, swipes: 40 }],
      ['exactly', { approvals: 20, swipes: 40 }],
      ['below', { approvals: 19, swipes: 40 }],
      ['never', { approvals: 0, swipes: 40 }],
    ])
    expect(rankTop(tallies, 0.5, 10, true).map((r) => r.key)).toEqual(['above', 'exactly'])
    expect(rankTop(tallies, 0.5, 10).map((r) => r.key)).toEqual(['above', 'exactly', 'below', 'never'])
    // If nobody has approved anything, there are no favourites.
    expect(rankTop(tallies, 0, 10, true).map((r) => r.key)).toEqual(['above', 'exactly', 'below'])
    expect(rankTop(new Map([['never', { approvals: 0, swipes: 40 }]]), 0, 10, true)).toEqual([])
  })
})

describe('boards', () => {
  const buildings = [
    { id: 'x', neighborhood: 'North Park', landUse: 'residential' },
    { id: 'y', neighborhood: 'North Park', landUse: 'civic' },
    { id: 'z', neighborhood: 'Hillcrest', landUse: 'residential' },
  ]

  it('adds buildings up into neighborhoods and building types', () => {
    const result = boards(
      [
        { building_id: 'x', approvals: 30, denials: 10 },
        { building_id: 'y', approvals: 5, denials: 35 },
        { building_id: 'z', approvals: 20, denials: 20 },
      ],
      buildings,
    )
    // The site average is 55 approvals in 120 swipes. Building y (5 in 40) and North Park
    // (35 in 80) are below it, so neither is listed.
    expect(result.buildings.map((b) => b.building)).toEqual(['x', 'z'])
    expect(result.neighborhoods).toEqual([{ neighborhood: 'Hillcrest', approvals: 20 }])
    expect(result.landUses.map((l) => [l.landUse, l.approvals])).toEqual([['residential', 50], ['civic', 5]])
  })

  it('ignores buildings that are no longer in the game', () => {
    // 'gone' doesn't count toward the average either, so x (the only building left) is at it.
    const result = boards([{ building_id: 'gone', approvals: 500, denials: 0 }, { building_id: 'x', approvals: 10, denials: 30 }], buildings)
    expect(result.buildings).toEqual([{ building: 'x', approvals: 10 }])
  })

  it('sends approvals in ranked order and never the score, so swipe counts cannot be worked out', () => {
    // With approvals and a score for every building type, the site average can be solved for,
    // and then each listed entry's swipes (and so its denials) from its own score.
    const result = boards(
      [
        { building_id: 'x', approvals: 30, denials: 10 },
        { building_id: 'y', approvals: 5, denials: 35 },
        { building_id: 'z', approvals: 20, denials: 20 },
      ],
      buildings,
    )
    for (const entry of [...result.buildings, ...result.neighborhoods, ...result.landUses]) {
      expect(Object.keys(entry).filter((k) => k !== 'building' && k !== 'neighborhood' && k !== 'landUse')).toEqual(['approvals'])
    }
    // x (30 of 40) still ranks above z (20 of 40): the order is all the score is used for.
    expect(result.buildings.map((b) => b.building)).toEqual(['x', 'z'])
  })

  it('is empty when nobody has swiped', () => {
    expect(boards([], buildings)).toEqual({ buildings: [], neighborhoods: [], landUses: [] })
  })
})

describe('GET /api/leaderboard', () => {
  let t: TestDb
  let clock: Date
  beforeAll(async () => {
    t = await startTestDb()
  })
  afterAll(() => t.stop())
  beforeEach(async () => {
    await t.reset()
    await t.db.batch(SCHEMA.map((sql) => t.db.prepare(sql)))
    clock = new Date(NOON)
  })

  const api = () => caller(createApi({ buildings: TEST_BUILDINGS, now: () => clock }), { DB: t.db, HASH_SECRET: TEST_SECRET })
  const total = (day: string, building: string, approvals: number, denials: number) =>
    t.db.prepare('INSERT INTO daily_totals (day, building_id, approvals, denials, matches) VALUES (?1, ?2, ?3, ?4, 0)').bind(day, building, approvals, denials).run()
  const names = (data: Record<string, unknown>) => (data.buildings as { building: string }[]).map((b) => b.building)

  it('returns the three boards for the week in progress', async () => {
    await total('2026-12-07', 'b01', 20, 20) // Monday of this week
    await total('2026-12-12', 'b01', 10, 10)
    await total('2026-12-12', 'b02', 5, 35)
    await total('2026-12-06', 'b03', 40, 0) // last week
    // This week b01 has 30 approvals in 60 swipes and b02 has 5 in 40, so the site average is
    // 35/100. b01 scores (30 + 5 x 0.35) / 65 = 0.488 and b02 scores (5 + 5 x 0.35) / 45 = 0.15.
    // b02 and its neighborhood are below the average, so only building types mention them.
    const res = await api().request('GET', '/api/leaderboard')
    expect(res.status).toBe(200)
    expect(res.data).toEqual({
      period: 'week',
      which: 'current',
      from: '2026-12-07',
      to: '2026-12-13',
      updated: NOON.replace('Z', '.000Z'),
      minSwipes: MIN_SWIPES,
      buildings: [{ building: 'b01', approvals: 30 }],
      neighborhoods: [{ neighborhood: 'North Park', approvals: 30 }],
      landUses: [
        { landUse: 'residential', approvals: 30 },
        { landUse: 'mixed-use', approvals: 5 },
      ],
    })
  })

  it('covers last week, this month, last month and all time', async () => {
    await total('2026-12-12', 'b01', 30, 10) // this week, this month
    await total('2026-12-06', 'b02', 30, 10) // last week, this month
    await total('2026-11-30', 'b03', 30, 10) // last week, last month
    await total('2026-11-02', 'b04', 30, 10) // last month
    await total('2025-06-01', 'b05', 30, 10) // long ago
    const get = async (query: string) => names((await api().request('GET', `/api/leaderboard?${query}`)).data).sort()
    expect(await get('period=week')).toEqual(['b01'])
    expect(await get('period=week&which=previous')).toEqual(['b02', 'b03'])
    expect(await get('period=month')).toEqual(['b01', 'b02'])
    expect(await get('period=month&which=previous')).toEqual(['b03', 'b04'])
    expect(await get('period=all')).toEqual(['b01', 'b02', 'b03', 'b04', 'b05'])
    const all = (await api().request('GET', '/api/leaderboard?period=all&which=previous')).data
    expect([all.which, all.from, all.to]).toEqual(['current', null, TODAY])
  })

  it('only ever returns the top of each list, and no denial or swipe counts', async () => {
    // Every building qualifies; b01 is the least liked and b60 the most.
    for (const [i, b] of TEST_BUILDINGS.entries()) await total(TODAY, b.id, i + 1, 100 - i)
    const res = await api().request('GET', '/api/leaderboard')
    expect(names(res.data)).toEqual(TEST_BUILDINGS.slice(-TOP_BUILDINGS).map((b) => b.id).reverse())
    expect((res.data.neighborhoods as unknown[]).length).toBeLessThanOrEqual(TOP_NEIGHBORHOODS)
    const text = JSON.stringify(res.data)
    expect(text).not.toMatch(/denial|denied|swipes"|matches/)
    expect(text).not.toContain('"b01"')
  })

  it('is never the whole ranking, however few buildings there are', async () => {
    // Four buildings, room for ten. The two approved less than average are not listed.
    await total(TODAY, 'b01', 30, 10)
    await total(TODAY, 'b02', 25, 15)
    await total(TODAY, 'b03', 10, 30)
    await total(TODAY, 'b04', 0, 40)
    const res = await api().request('GET', '/api/leaderboard')
    expect(names(res.data)).toEqual(['b01', 'b02'])
    expect(JSON.stringify(res.data.buildings)).not.toMatch(/b03|b04/)
  })

  it(`leaves out buildings with fewer than ${MIN_SWIPES} swipes`, async () => {
    await total(TODAY, 'b01', MIN_SWIPES - 1, 0)
    await total(TODAY, 'b02', MIN_SWIPES, 0)
    expect(names((await api().request('GET', '/api/leaderboard')).data)).toEqual(['b02'])
  })

  it('reuses a computed board until it expires', async () => {
    await total(TODAY, 'b01', 30, 10)
    const a = api()
    expect(names((await a.request('GET', '/api/leaderboard')).data)).toEqual(['b01'])
    await total(TODAY, 'b02', 30, 10)
    clock = new Date(clock.getTime() + (TTL_SECONDS.current - 1) * 1000)
    // A different Worker gets the same stored answer: the cache is in the database.
    const later = await api().request('GET', '/api/leaderboard')
    expect(names(later.data)).toEqual(['b01'])
    expect(later.data.updated).toBe(NOON.replace('Z', '.000Z'))
    clock = new Date(clock.getTime() + 2000)
    expect(names((await a.request('GET', '/api/leaderboard')).data)).toEqual(['b01', 'b02'])
  })

  it('caches each board separately', async () => {
    await total(TODAY, 'b01', 30, 10)
    await total('2026-11-02', 'b04', 30, 10)
    const a = api()
    await a.request('GET', '/api/leaderboard?period=week')
    expect(names((await a.request('GET', '/api/leaderboard?period=month&which=previous')).data)).toEqual(['b04'])
    expect(names((await a.request('GET', '/api/leaderboard?period=all')).data)).toEqual(['b01', 'b04'])
    const rows = await t.db.prepare('SELECT key, expires FROM cache ORDER BY key').all<{ key: string; expires: number }>()
    const at = Math.floor(clock.getTime() / 1000)
    expect(rows.results).toEqual([
      { key: 'leaderboard:all:current:all', expires: at + TTL_SECONDS.current },
      { key: 'leaderboard:month:previous:2026-11-01', expires: at + TTL_SECONDS.previous },
      { key: 'leaderboard:week:current:2026-12-07', expires: at + TTL_SECONDS.current },
    ])
  })

  it('lets browsers reuse it for a few minutes', async () => {
    const a = api()
    expect((await a.request('GET', '/api/leaderboard')).headers.get('cache-control')).toBe('public, max-age=300')
    expect((await a.request('GET', '/api/leaderboard?which=previous')).headers.get('cache-control')).toBe('public, max-age=1800')
  })

  it('is empty on a new database', async () => {
    await t.reset()
    const res = await api().request('GET', '/api/leaderboard?period=all')
    expect(res.status).toBe(200)
    expect([res.data.buildings, res.data.neighborhoods, res.data.landUses]).toEqual([[], [], []])
  })

  it('refuses bad queries and other methods', async () => {
    const a = api()
    expect((await a.request('GET', '/api/leaderboard?period=decade')).status).toBe(400)
    expect((await a.request('GET', '/api/leaderboard?which=next')).status).toBe(400)
    const post = await a.request('POST', '/api/leaderboard', {})
    expect([post.status, post.headers.get('allow')]).toEqual([405, 'GET'])
    expect((await a.request('GET', '/api/constructor')).status).toBe(404)
    expect((await a.request('GET', '/api/__proto__')).status).toBe(404)
  })

  it('counts swipes sent by players', async () => {
    const a = api()
    // 25 devices approve b01; 5 of them also approve b02, the rest deny it.
    for (let i = 0; i < 25; i++) {
      const device = `device-${String(i).padStart(4, '0')}-aaaaaaaaaaaa`
      const events = [
        { building: 'b01', direction: 'approve', matched: i % 2 === 0, day: TODAY },
        { building: 'b02', direction: i < 5 ? 'approve' : 'deny', matched: false, day: TODAY },
      ]
      expect((await a.request('POST', '/api/swipes', { device, events })).data).toEqual({ accepted: 2 })
    }
    const res = await a.request('GET', '/api/leaderboard')
    // b02 (5 approvals in 25 swipes) is below the site average of 30 in 50, so it isn't listed.
    expect(res.data.buildings).toEqual([{ building: 'b01', approvals: 25 }])
  })
})
