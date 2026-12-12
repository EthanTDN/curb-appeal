// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApi, type Env } from './api'
import { SCHEMA } from './db'
import { ALL_TIME_DAYS, isTeamMember } from './team'
import { TEST_BUILDINGS, TEST_SECRET, caller, startTestDb, type TestDb } from './testDb'
import { TEST_PROJECT, bearer, tokenMaker, type TokenMaker } from './testTokens'
import { addDays } from './time'
import { tokenReader } from './verifyIdToken'

const NOW = new Date('2026-12-12T20:00:00Z')
const TODAY = '2026-12-12'
const editor = { uid: 'uid-editor', email: 'Editor@BuildSD.org', emailVerified: true }
const reader = { uid: 'uid-reader', email: 'reader@example.com', emailVerified: true }

describe('isTeamMember', () => {
  it('goes by user id or by verified email', () => {
    expect(isTeamMember({ uid: 'u1' }, { TEAM_UIDS: 'u0, u1' })).toBe(true)
    expect(isTeamMember({ uid: 'u2' }, { TEAM_UIDS: 'u0, u1' })).toBe(false)
    expect(isTeamMember({ uid: 'x', email: 'a@buildsd.org', emailVerified: true }, { TEAM_EMAILS: 'A@BuildSD.org ,b@buildsd.org' })).toBe(true)
    expect(isTeamMember({ uid: 'x', email: 'c@buildsd.org', emailVerified: true }, { TEAM_EMAILS: 'a@buildsd.org' })).toBe(false)
  })

  it("doesn't trust an email Firebase hasn't verified", () => {
    expect(isTeamMember({ uid: 'x', email: 'a@buildsd.org', emailVerified: false }, { TEAM_EMAILS: 'a@buildsd.org' })).toBe(false)
    expect(isTeamMember({ uid: 'x', email: 'a@buildsd.org' }, { TEAM_EMAILS: 'a@buildsd.org' })).toBe(false)
  })

  it('lets nobody in when no one is listed', () => {
    expect(isTeamMember(editor, {})).toBe(false)
    expect(isTeamMember(editor, { TEAM_UIDS: '', TEAM_EMAILS: ' , ' })).toBe(false)
    expect(isTeamMember({ uid: '' }, { TEAM_UIDS: ',' })).toBe(false)
  })
})

describe('tokenReader', () => {
  it("asks Google for its keys again when a token names one it hasn't seen", async () => {
    const old = await tokenMaker('old-key')
    const rotated = await tokenMaker('new-key')
    const keys = vi.fn(async (refresh?: boolean) => (refresh ? rotated.keys() : old.keys()))
    const user = tokenReader(keys, () => Math.floor(NOW.getTime() / 1000))
    const request = new Request('https://x.test/', { headers: bearer(await rotated.token(editor, NOW)) })
    expect(await user(request, TEST_PROJECT)).toMatchObject({ uid: editor.uid })
    expect(keys.mock.calls).toEqual([[], [true]])
  })

  it('treats a missing token, a missing project and unreachable keys as signed out', async () => {
    const t = await tokenMaker()
    const at = () => Math.floor(NOW.getTime() / 1000)
    const good = new Request('https://x.test/', { headers: bearer(await t.token(editor, NOW)) })
    expect(await tokenReader(t.keys, at)(new Request('https://x.test/'), TEST_PROJECT)).toBeNull()
    expect(await tokenReader(t.keys, at)(good, undefined)).toBeNull()
    expect(await tokenReader(async () => { throw new Error('offline') }, at)(good, TEST_PROJECT)).toBeNull()
    expect(await tokenReader(t.keys, at)(new Request('https://x.test/', { headers: { Authorization: 'Bearer not.a.token' } }), TEST_PROJECT)).toBeNull()
  })
})

describe('GET /api/team-stats', () => {
  let t: TestDb
  let tokens: TokenMaker
  beforeAll(async () => {
    t = await startTestDb()
    tokens = await tokenMaker()
  })
  afterAll(() => t.stop())
  beforeEach(async () => {
    await t.reset()
    await t.db.batch(SCHEMA.map((sql) => t.db.prepare(sql)))
  })

  const team: Env = { FIREBASE_PROJECT_ID: TEST_PROJECT, TEAM_EMAILS: 'editor@buildsd.org' }
  const api = (settings: Env = team) =>
    caller(createApi({ buildings: TEST_BUILDINGS, now: () => NOW, keys: tokens.keys }), { DB: t.db, HASH_SECRET: TEST_SECRET, ...settings })
  const as = async (user: { uid: string; email?: string; emailVerified?: boolean }, claims?: Record<string, unknown>) => bearer(await tokens.token(user, NOW, claims))
  const total = (day: string, building: string, approvals: number, denials: number, matches = 0) =>
    t.db.prepare('INSERT INTO daily_totals (day, building_id, approvals, denials, matches) VALUES (?1, ?2, ?3, ?4, ?5)').bind(day, building, approvals, denials, matches).run()

  it('gives the team denials, matches and day-by-day totals', async () => {
    await total('2026-12-07', 'b01', 20, 20, 9)
    await total(TODAY, 'b01', 10, 10, 3)
    await total(TODAY, 'b02', 1, 70)
    await total(TODAY, 'retired-building', 2, 3, 1)
    await total('2026-12-06', 'b03', 40, 0) // last week
    const res = await api().request('GET', '/api/team-stats', undefined, await as(editor))
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    expect(res.data).toEqual({
      period: 'week',
      which: 'current',
      from: '2026-12-07',
      to: '2026-12-13',
      updated: NOW.toISOString(),
      buildings: [
        { building: 'b02', approvals: 1, denials: 70, matches: 0 },
        { building: 'b01', approvals: 30, denials: 30, matches: 12 },
        { building: 'retired-building', approvals: 2, denials: 3, matches: 1 },
      ],
      days: [
        { day: '2026-12-07', approvals: 20, denials: 20, matches: 9 },
        { day: TODAY, approvals: 13, denials: 83, matches: 4 },
      ],
    })
  })

  it('covers the same periods as the leaderboard', async () => {
    await total(TODAY, 'b01', 1, 1)
    await total('2026-11-02', 'b04', 1, 1)
    const a = api()
    const headers = await as(editor)
    const get = async (q: string) => ((await a.request('GET', `/api/team-stats?${q}`, undefined, headers)).data.buildings as { building: string }[]).map((b) => b.building)
    expect(await get('period=month')).toEqual(['b01'])
    expect(await get('period=month&which=previous')).toEqual(['b04'])
    expect(await get('period=all')).toEqual(['b01', 'b04'])
    expect((await a.request('GET', '/api/team-stats?period=never', undefined, headers)).status).toBe(400)
  })

  it(`lists the last ${ALL_TIME_DAYS} days for all time, oldest first`, async () => {
    await t.db.batch(Array.from({ length: ALL_TIME_DAYS + 10 }, (_, i) => t.db.prepare('INSERT INTO daily_totals VALUES (?1, ?2, 1, 0, 0)').bind(addDays(TODAY, -i), 'b01')))
    const res = await api().request('GET', '/api/team-stats?period=all', undefined, await as(editor))
    const days = (res.data.days as { day: string }[]).map((d) => d.day)
    expect(days).toHaveLength(ALL_TIME_DAYS)
    expect([days[0], days.at(-1)]).toEqual([addDays(TODAY, -(ALL_TIME_DAYS - 1)), TODAY])
    expect((res.data.buildings as { approvals: number }[])[0].approvals).toBe(ALL_TIME_DAYS + 10)
  })

  it('lets in a listed user id as well as a listed email', async () => {
    const byUid = api({ FIREBASE_PROJECT_ID: TEST_PROJECT, TEAM_UIDS: 'uid-reader' })
    expect((await byUid.request('GET', '/api/team-stats', undefined, await as(reader))).status).toBe(200)
    expect((await byUid.request('GET', '/api/team-stats', undefined, await as(editor))).status).toBe(404)
  })

  it("doesn't exist for anyone else", async () => {
    await total(TODAY, 'b01', 1, 70)
    const a = api()
    const refused = [
      await a.request('GET', '/api/team-stats'), // not signed in
      await a.request('GET', '/api/team-stats', undefined, await as(reader)), // signed in, not on the team
      await a.request('GET', '/api/team-stats', undefined, await as({ ...editor, emailVerified: false })), // unverified email
      await a.request('GET', '/api/team-stats', undefined, await as(editor, { exp: Math.floor(NOW.getTime() / 1000) - 3600 })), // expired
      await a.request('GET', '/api/team-stats', undefined, await as(editor, { aud: 'another-project' })), // another Firebase project
      await a.request('GET', '/api/team-stats', undefined, bearer(await (await tokenMaker()).token(editor, NOW))), // signed by someone else
      await a.request('GET', '/api/team-stats', undefined, { Authorization: 'Bearer editor@buildsd.org' }),
      await a.request('GET', '/api/team-stats?period=never'), // even a bad query gives nothing away
    ]
    for (const res of refused) {
      expect(res.status).toBe(404)
      expect(res.data).toEqual({ error: 'not-found' })
    }
  })

  it('is off until both the Firebase project and a team list are set', async () => {
    const headers = await as(editor)
    for (const settings of [{}, { FIREBASE_PROJECT_ID: TEST_PROJECT }, { TEAM_EMAILS: 'editor@buildsd.org' }, { FIREBASE_PROJECT_ID: TEST_PROJECT, TEAM_EMAILS: '' }]) {
      expect((await api(settings).request('GET', '/api/team-stats', undefined, headers)).status).toBe(404)
    }
  })

  it('takes GET only', async () => {
    const res = await api().request('POST', '/api/team-stats', {}, await as(editor))
    expect([res.status, res.headers.get('allow')]).toEqual([405, 'GET'])
  })
})
