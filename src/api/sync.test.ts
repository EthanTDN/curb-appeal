import { describe, expect, it, vi } from 'vitest'
import type { GameState } from '../game/game'
import { memoryStorage } from '../game/storage'
import { PROGRESS_URL, SYNC_KEY, createSync } from './sync'

const TODAY = '2026-12-12'
const state = (extra: Partial<GameState> = {}): GameState => ({ version: 1, day: TODAY, swipesToday: 0, seenToday: [], approvedToday: [], matches: [], totals: { approved: 0, denied: 0 }, ...extra })
const local = state({ matches: [{ id: 'a', at: '2026-12-10T10:00:00.000Z' }] })
const theirs = state({ matches: [{ id: 'b', at: '2026-12-11T10:00:00.000Z' }] })
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

type Call = { method: string; body: { progress?: GameState; epoch?: number | null; profile?: unknown } | null; init: RequestInit }

function setup(respond: (call: Call) => Response | Promise<Response>, stored: Record<string, string> = {}, token: string | null = 'the-token') {
  const kv = memoryStorage(stored)
  const calls: Call[] = []
  const fetchFn = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    const call = { method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : null, init: init ?? {} }
    calls.push(call)
    return respond(call)
  })
  const sync = createSync({ kv, getToken: async () => token, fetch: fetchFn as unknown as typeof fetch })
  const meta = () => JSON.parse(kv.get(SYNC_KEY) ?? 'null')
  return { kv, sync, calls, fetchFn, meta }
}

describe('syncing progress with the account', () => {
  it("sends this device's progress and asks to merge what comes back", async () => {
    const { sync, calls, fetchFn, meta } = setup(() => reply({ progress: theirs, epoch: 0, replaced: false }))
    expect(await sync.sync('u1', local)).toEqual({ status: 'merge', progress: theirs })
    expect(fetchFn.mock.calls[0][0]).toBe(PROGRESS_URL)
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ method: 'PUT', body: { progress: local, epoch: null } })
    expect(calls[0].init).toMatchObject({ cache: 'no-store', keepalive: false, headers: { Authorization: 'Bearer the-token', 'Content-Type': 'application/json' } })
    expect(meta()).toEqual({ uid: 'u1', epoch: 0 })
  })

  it('says which reset it last saw, from then on', async () => {
    const { sync, calls } = setup(() => reply({ progress: theirs, epoch: 3, replaced: false }))
    await sync.sync('u1', local)
    await sync.sync('u1', local, { keepalive: true })
    expect(calls.map((c) => c.body?.epoch)).toEqual([null, 3])
    expect(calls[1].init.keepalive).toBe(true)
  })

  it("takes the account's game as it is when the account was reset from another device", async () => {
    const { sync, meta } = setup(() => reply({ progress: null, epoch: 1, replaced: true }), { [SYNC_KEY]: JSON.stringify({ uid: 'u1', epoch: 0 }) })
    expect(await sync.sync('u1', local)).toEqual({ status: 'replace', progress: null })
    expect(meta()).toEqual({ uid: 'u1', epoch: 1 })
  })

  it("doesn't mix two accounts on one device: a different account's game replaces what's there", async () => {
    const { sync, calls, meta } = setup(() => reply({ progress: theirs, epoch: 2 }), { [SYNC_KEY]: JSON.stringify({ uid: 'someone-else', epoch: 5 }) })
    expect(await sync.sync('u1', local)).toEqual({ status: 'replace', progress: theirs })
    expect(calls.map((c) => c.method)).toEqual(['GET']) // nothing from this device was sent
    expect(meta()).toEqual({ uid: 'u1', epoch: 2 })
    // From here on it is u1's device.
    await sync.sync('u1', theirs)
    expect(calls[1]).toMatchObject({ method: 'PUT', body: { epoch: 2 } })
  })

  it('a new account with nothing saved starts the device over', async () => {
    const { sync } = setup(() => reply({ progress: null, epoch: 0 }), { [SYNC_KEY]: JSON.stringify({ uid: 'someone-else', epoch: 0 }) })
    expect(await sync.sync('u1', local)).toEqual({ status: 'replace', progress: null })
  })

  it('fails quietly offline, on a server error, or signed out, and can try again', async () => {
    const offline = setup(() => { throw new TypeError('Failed to fetch') })
    expect(await offline.sync.sync('u1', local)).toEqual({ status: 'failed' })
    expect(offline.meta()).toBeNull()

    let up = false
    const flaky = setup(() => (up ? reply({ progress: theirs, epoch: 0, replaced: false }) : reply({ error: 'server-error' }, 500)))
    expect(await flaky.sync.sync('u1', local)).toEqual({ status: 'failed' })
    up = true
    expect(await flaky.sync.sync('u1', local)).toEqual({ status: 'merge', progress: theirs })

    const signedOut = setup(() => reply({}), {}, null)
    expect(await signedOut.sync.sync('u1', local)).toEqual({ status: 'failed' })
    expect(signedOut.fetchFn).not.toHaveBeenCalled()
  })

  it('stops asking for the visit where there is no account API', async () => {
    for (const respond of [
      () => reply({ error: 'not-found' }, 404),
      () => reply({ error: 'sign-in-required' }, 401),
      () => reply({ error: 'bad-request' }, 400),
      () => new Response('<!doctype html><title>Curb Appeal</title>'),
      () => reply({ progress: { version: 9 }, epoch: 0 }),
      () => reply({ progress: theirs }),
    ]) {
      const { sync, fetchFn } = setup(respond)
      expect(await sync.sync('u1', local)).toEqual({ status: 'off' })
      expect(await sync.sync('u1', local)).toEqual({ status: 'off' })
      expect(fetchFn).toHaveBeenCalledTimes(1)
    }
  })
})

describe('resetting progress on a signed-in device', () => {
  it("removes the account's saved game and remembers the new epoch", async () => {
    const { sync, calls, meta } = setup(() => reply({ progress: null, epoch: 4 }), { [SYNC_KEY]: JSON.stringify({ uid: 'u1', epoch: 3 }) })
    await sync.reset('u1')
    expect(calls.map((c) => c.method)).toEqual(['DELETE'])
    expect(meta()).toEqual({ uid: 'u1', epoch: 4 })
  })

  it('offline: remembers the reset and does it before the next save', async () => {
    let online = false
    const { sync, calls, meta } = setup((call) => {
      if (!online) throw new TypeError('Failed to fetch')
      return call.method === 'DELETE' ? reply({ progress: null, epoch: 4 }) : reply({ progress: call.body!.progress, epoch: 4, replaced: false })
    }, { [SYNC_KEY]: JSON.stringify({ uid: 'u1', epoch: 3 }) })

    await sync.reset('u1')
    expect(meta()).toEqual({ uid: 'u1', epoch: 3, reset: true })
    expect(await sync.sync('u1', state())).toEqual({ status: 'failed' })
    expect(meta()).toEqual({ uid: 'u1', epoch: 3, reset: true })

    online = true
    const fresh = state({ matches: [{ id: 'c', at: '2026-12-12T12:00:00.000Z' }] })
    expect(await sync.sync('u1', fresh)).toEqual({ status: 'merge', progress: fresh })
    // The two requests made once back online: the reset first, then the save.
    expect(calls.slice(-2).map((c) => [c.method, c.body?.epoch ?? null])).toEqual([['DELETE', null], ['PUT', 4]])
    expect(meta()).toEqual({ uid: 'u1', epoch: 4 })
  })

  it('throws away the reply to a save that was sent before the reset', async () => {
    let answerSave: (r: Response) => void = () => {}
    const { sync, calls, meta } = setup((call) =>
      call.method === 'PUT' ? new Promise<Response>((resolve) => (answerSave = resolve)) : reply({ progress: null, epoch: 1 }),
    )
    const saving = sync.sync('u1', local)
    await vi.waitFor(() => expect(calls.map((c) => c.method)).toEqual(['PUT']))
    await sync.reset('u1')
    answerSave(reply({ progress: local, epoch: 0, replaced: false })) // the old portfolio, on its way back
    expect(await saving).toEqual({ status: 'failed' })
    expect(meta()).toEqual({ uid: 'u1', epoch: 1 })
  })

  it('on a device that never synced, still tells the account', async () => {
    const { sync, calls, meta } = setup(() => reply({ progress: null, epoch: 1 }))
    await sync.reset('u1')
    expect(calls.map((c) => c.method)).toEqual(['DELETE'])
    expect(meta()).toEqual({ uid: 'u1', epoch: 1 })
  })
})

describe('the dating profile travels with the save', () => {
  const mine = { version: 1 as const, avatar: 'trolley' as const, answers: [{ prompt: 'ideal-neighborhood', answer: 'trolley-line' }, { prompt: 'dealbreaker', answer: 'blank-walls' }, { prompt: 'love-language', answer: 'bike-lanes' }], lookingFor: { types: [], heights: [], stages: [], extras: [] }, updatedAt: '2026-12-10T08:00:00.000Z' }
  const newer = { ...mine, avatar: 'sun' as const, updatedAt: '2026-12-12T08:00:00.000Z' }

  it("sends this device's record and hands back the account's", async () => {
    const { sync, calls } = setup(() => reply({ progress: theirs, epoch: 0, replaced: false, profile: newer }))
    expect(await sync.sync('u1', local, { profile: mine })).toEqual({ status: 'merge', progress: theirs, profile: newer })
    expect(calls[0].body).toEqual({ progress: local, epoch: null, profile: mine })
  })

  it('says nothing about a profile when the device never had one', async () => {
    const { sync, calls } = setup(() => reply({ progress: theirs, epoch: 0, replaced: false }))
    expect(await sync.sync('u1', local, { profile: null })).toEqual({ status: 'merge', progress: theirs })
    expect(calls[0].body).toEqual({ progress: local, epoch: null })
  })

  it('passes on a deletion, and a profile that comes with a replaced game', async () => {
    const gone = { deleted: true, updatedAt: '2026-12-12T08:00:00.000Z' }
    const deleted = setup(() => reply({ progress: theirs, epoch: 0, replaced: false, profile: gone }))
    expect(await deleted.sync.sync('u1', local, { profile: mine })).toEqual({ status: 'merge', progress: theirs, profile: gone })
    const replaced = setup(() => reply({ progress: null, epoch: 1, replaced: true, profile: newer }), { [SYNC_KEY]: JSON.stringify({ uid: 'u1', epoch: 0 }) })
    expect(await replaced.sync.sync('u1', local, { profile: mine })).toEqual({ status: 'replace', progress: null, profile: newer })
  })

  it("brings the profile along when the device switches to another account, without sending this one's", async () => {
    const { sync, calls } = setup(() => reply({ progress: theirs, epoch: 0, profile: newer }), { [SYNC_KEY]: JSON.stringify({ uid: 'someone-else', epoch: 0 }) })
    expect(await sync.sync('u1', local, { profile: mine })).toEqual({ status: 'replace', progress: theirs, profile: newer })
    expect(calls.map((c) => [c.method, c.body])).toEqual([['GET', null]])
  })

  it("ignores a record that doesn't check out, and still syncs the game", async () => {
    for (const bad of [{ ...newer, avatar: 'dragon' }, { ...newer, updatedAt: 'soon' }, 'profile', 7]) {
      const { sync } = setup(() => reply({ progress: theirs, epoch: 0, replaced: false, profile: bad }))
      expect(await sync.sync('u1', local, { profile: mine })).toEqual({ status: 'merge', progress: theirs })
    }
  })

  it('drops a name, should a server ever send one', async () => {
    const { sync } = setup(() => reply({ progress: theirs, epoch: 0, replaced: false, profile: { ...newer, name: 'Somebody' } }))
    expect(await sync.sync('u1', local, { profile: mine })).toEqual({ status: 'merge', progress: theirs, profile: newer })
  })
})

