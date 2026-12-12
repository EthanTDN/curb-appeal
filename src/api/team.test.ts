import { describe, expect, it, vi } from 'vitest'
import { approvalRate, parseTeamStats, sorted, sum, teamStatsLoader } from './team'

const reply = {
  period: 'week',
  which: 'current',
  from: '2026-12-07',
  to: '2026-12-13',
  updated: '2026-12-12T20:00:00.000Z',
  buildings: [
    { building: 'a', approvals: 1, denials: 70, matches: 0 },
    { building: 'b', approvals: 30, denials: 30, matches: 12 },
    { building: 'c', approvals: 9, denials: 1, matches: 4 },
  ],
  days: [{ day: '2026-12-12', approvals: 40, denials: 101, matches: 16 }],
}
const ok = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })

describe('parseTeamStats', () => {
  it('keeps the fields the page uses', () => {
    const { updated: _, ...rest } = reply
    expect(parseTeamStats(reply)).toEqual(rest)
    expect(parseTeamStats({ ...reply, period: 'all', from: null })?.from).toBeNull()
  })

  it('refuses anything else', () => {
    for (const bad of [null, 'a web page', {}, { ...reply, period: 'year' }, { ...reply, which: 'next' }, { ...reply, days: null }, { ...reply, to: 5 },
      { ...reply, buildings: [{ building: 'a', approvals: -1, denials: 0, matches: 0 }] },
      { ...reply, buildings: [{ building: 'a', approvals: 1.5, denials: 0, matches: 0 }] },
      { ...reply, days: [{ approvals: 1, denials: 0, matches: 0 }] }]) {
      expect(parseTeamStats(bad)).toBeNull()
    }
  })
})

describe('teamStatsLoader', () => {
  it('asks with the sign-in token and never from a cache', async () => {
    const fetchFn = vi.fn(async () => ok(reply))
    const stats = await teamStatsLoader(async () => 'the-token', fetchFn)('month', 'previous')
    expect(stats?.buildings).toHaveLength(3)
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/team-stats?period=month&which=previous')
    expect(init.headers).toMatchObject({ Authorization: 'Bearer the-token' })
    expect(init.cache).toBe('no-store')
  })

  it("gives null, without asking, when nobody is signed in", async () => {
    const fetchFn = vi.fn(async () => ok(reply))
    expect(await teamStatsLoader(async () => null, fetchFn)('week', 'current')).toBeNull()
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it("gives null when the account isn't on the team", async () => {
    const fetchFn = vi.fn(async () => new Response('{"error":"not-found"}', { status: 404 }))
    expect(await teamStatsLoader(async () => 't', fetchFn)('week', 'current')).toBeNull()
  })

  it('fails on a server error or a reply it does not understand', async () => {
    await expect(teamStatsLoader(async () => 't', async () => new Response('', { status: 500 }))('week', 'current')).rejects.toThrow(/HTTP 500/)
    await expect(teamStatsLoader(async () => 't', async () => new Response('<!doctype html>'))('week', 'current')).rejects.toThrow(/not understood/)
  })
})

describe('the numbers on the page', () => {
  it('adds up totals and works out approval rates', () => {
    expect(sum(reply.buildings)).toEqual({ approvals: 40, denials: 101, matches: 16 })
    expect(sum([])).toEqual({ approvals: 0, denials: 0, matches: 0 })
    expect(reply.buildings.map(approvalRate)).toEqual([1, 50, 90])
    expect(approvalRate({ approvals: 0, denials: 0, matches: 0 })).toBeNull()
  })

  it('sorts by swipes, approvals, denials or rate, biggest first', () => {
    const ids = (by: Parameters<typeof sorted>[1]) => sorted(reply.buildings, by).map((b) => b.building)
    expect(ids('swipes')).toEqual(['a', 'b', 'c'])
    expect(ids('approvals')).toEqual(['b', 'c', 'a'])
    expect(ids('denials')).toEqual(['a', 'b', 'c'])
    expect(ids('rate')).toEqual(['c', 'b', 'a'])
    expect(reply.buildings.map((b) => b.building)).toEqual(['a', 'b', 'c']) // the original is untouched
  })
})
