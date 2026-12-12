import { describe, expect, it, vi } from 'vitest'
import { LEADERBOARD_URL, datesLabel, leaderboardLoader, parseLeaderboard, rangeLabel, topHeading } from './leaderboard'

const reply = {
  period: 'week',
  which: 'current',
  from: '2026-12-07',
  to: '2026-12-13',
  updated: '2026-12-12T20:00:00.000Z',
  minSwipes: 20,
  buildings: [{ building: 'a', approvals: 30, score: 0.5 }],
  neighborhoods: [{ neighborhood: 'North Park', approvals: 30, score: 0.5 }],
  landUses: [{ landUse: 'civic', approvals: 30, score: 0.5 }],
}
const { updated: _updated, ...board } = reply

describe('parseLeaderboard', () => {
  it('reads a reply from the API', () => {
    expect(parseLeaderboard(reply)).toEqual(board)
    expect(parseLeaderboard({ ...reply, period: 'all', from: null })).toMatchObject({ period: 'all', from: null })
  })

  it('refuses anything that is not a leaderboard', () => {
    for (const bad of [
      null,
      'a web page',
      [],
      {},
      { ...reply, period: 'year' },
      { ...reply, which: 'next' },
      { ...reply, from: 7 },
      { ...reply, minSwipes: '20' },
      { ...reply, buildings: undefined },
      { ...reply, buildings: [{ building: 'a', approvals: '30', score: 0.5 }] },
      { ...reply, neighborhoods: [{ name: 'North Park', approvals: 30, score: 0.5 }] },
      { ...reply, landUses: [null] },
    ]) {
      expect(parseLeaderboard(bad)).toBeNull()
    }
  })

  it('keeps only the fields the page uses', () => {
    const parsed = parseLeaderboard({ ...reply, buildings: [{ building: 'a', approvals: 30, score: 0.5, denials: 99 }] })
    expect(parsed!.buildings[0]).toEqual({ building: 'a', approvals: 30, score: 0.5 })
  })
})

describe('leaderboardLoader', () => {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

  it('asks for the period and returns the board', async () => {
    const fetchFn = vi.fn(async () => json(reply))
    const load = leaderboardLoader(fetchFn as unknown as typeof fetch)
    expect(await load('week', 'current')).toEqual(board)
    expect(fetchFn.mock.calls[0]).toEqual([`${LEADERBOARD_URL}?period=week&which=current`, { headers: { Accept: 'application/json' } }])
    await load('month', 'previous')
    expect((fetchFn.mock.calls[1] as unknown[])[0]).toBe(`${LEADERBOARD_URL}?period=month&which=previous`)
  })

  it('fails on an error, a web page, or a reply of the wrong shape', async () => {
    const failing = [
      async () => json({ error: 'server-error' }, 500),
      async () => new Response('<!doctype html><title>Curb Appeal</title>', { status: 200 }),
      async () => json({ hello: 'world' }),
      async () => { throw new TypeError('Failed to fetch') },
    ]
    for (const fetchFn of failing) {
      await expect(leaderboardLoader(fetchFn as unknown as typeof fetch)('week', 'current')).rejects.toThrow()
    }
  })
})

describe('rangeLabel', () => {
  it('names weeks, months and all time', () => {
    expect(rangeLabel({ period: 'week', which: 'current', from: '2026-12-07', to: '2026-12-13' })).toBe('This week, Dec 7 – 13')
    expect(rangeLabel({ period: 'week', which: 'previous', from: '2026-11-30', to: '2026-12-06' })).toBe('Last week, Nov 30 – Dec 6')
    expect(rangeLabel({ period: 'month', which: 'current', from: '2026-12-01', to: '2026-12-31' })).toBe('December 2026')
    expect(rangeLabel({ period: 'month', which: 'previous', from: '2026-11-01', to: '2026-11-30' })).toBe('November 2026')
    expect(rangeLabel({ period: 'all', which: 'current', from: null, to: '2026-12-12' })).toBe('All time')
  })
})

describe('topHeading and datesLabel', () => {
  it('title the number one of each board', () => {
    expect(topHeading({ period: 'week', which: 'current' })).toBe("This week's most approved")
    expect(topHeading({ period: 'week', which: 'previous' })).toBe("Last week's most approved")
    expect(topHeading({ period: 'month', which: 'current' })).toBe("This month's most approved")
    expect(topHeading({ period: 'month', which: 'previous' })).toBe("Last month's most approved")
    expect(topHeading({ period: 'all', which: 'current' })).toBe('Most approved of all time')
  })

  it('give the dates without the words', () => {
    expect(datesLabel({ period: 'week', which: 'current', from: '2026-12-07', to: '2026-12-13' })).toBe('Dec 7 – 13')
    expect(datesLabel({ period: 'week', which: 'previous', from: '2026-11-30', to: '2026-12-06' })).toBe('Nov 30 – Dec 6')
    expect(datesLabel({ period: 'month', which: 'previous', from: '2026-11-01', to: '2026-11-30' })).toBe('November 2026')
    expect(datesLabel({ period: 'all', which: 'current', from: null, to: '2026-12-12' })).toBe('')
  })
})
