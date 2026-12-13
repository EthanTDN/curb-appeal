// @vitest-environment node
// The app's sync code (src/api/sync.ts) talking to the real API and a real local database:
// one player, a phone and a laptop.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createSync, type SyncOutcome } from '../src/api/sync'
import { deck, newState, reopened, swipe, undo, type GameState } from '../src/game/game'
import { mergeProgress } from '../src/game/merge'
import { memoryStorage } from '../src/game/storage'
import type { Building } from '../src/data/schema'
import { createApi } from './api'
import { TEST_BUILDINGS, TEST_SECRET, startTestDb, type TestDb } from './testDb'
import { TEST_PROJECT, tokenMaker, type TokenMaker } from './testTokens'

const NOW = new Date(2026, 11, 12, 12)
const building = (id: string) => ({ id, rarity: 'common' }) as Building

/** A device: its own storage and saved game, signed in to one account. */
function device(api: ReturnType<typeof createApi>, db: TestDb['db'], tokens: TokenMaker, uid: string) {
  const fetchFn = ((url: string, init?: RequestInit) =>
    api(new Request(`https://curb-appeal.test${url}`, init), { DB: db, HASH_SECRET: TEST_SECRET, FIREBASE_PROJECT_ID: TEST_PROJECT }, { waitUntil: () => {} })) as unknown as typeof fetch
  const kv = memoryStorage()
  let who = uid
  const sync = createSync({ kv, fetch: fetchFn, getToken: () => tokens.token({ uid: who }, NOW) })
  const d = {
    state: newState(NOW),
    /** Approves a building and matches with it. */
    match(id: string) {
      const r = swipe(d.state, building(id), 'approve', NOW, () => 0)
      if (!r.ok) throw new Error(`could not swipe ${id}`)
      d.state = r.state
    },
    deny(id: string) {
      const r = swipe(d.state, building(id), 'deny', NOW)
      if (!r.ok) throw new Error(`could not swipe ${id}`)
      d.state = r.state
    },
    /** Takes back the last denial; false if the game won't allow it. */
    undo(): boolean {
      const r = undo(d.state, NOW)
      if (r.ok) d.state = r.state
      return r.ok
    },
    signInAs(other: string) {
      who = other
    },
    /** Syncs and takes the result, the way App does. */
    async sync(): Promise<SyncOutcome['status']> {
      const outcome = await sync.sync(who, d.state)
      if (outcome.status === 'merge') d.state = mergeProgress(d.state, outcome.progress, NOW)
      if (outcome.status === 'replace') d.state = outcome.progress ?? newState(NOW)
      return outcome.status
    },
    async reset() {
      d.state = newState(NOW)
      await sync.reset(who)
    },
    matches: () => d.state.matches.map((m) => m.id).sort(),
  }
  return d
}

describe('one account on two devices', () => {
  let t: TestDb
  let tokens: TokenMaker
  let api: ReturnType<typeof createApi>
  beforeAll(async () => {
    t = await startTestDb()
    tokens = await tokenMaker()
  })
  afterAll(() => t.stop())
  beforeEach(async () => {
    await t.reset()
    api = createApi({ buildings: TEST_BUILDINGS, now: () => NOW, keys: tokens.keys })
  })
  const make = (uid = 'uid-sam') => device(api, t.db, tokens, uid)

  it("a portfolio started on the phone shows up on the laptop, and the laptop's on the phone", async () => {
    const phone = make()
    const laptop = make()
    phone.match('b01')
    phone.match('b02')
    laptop.match('b03')
    expect(await phone.sync()).toBe('merge')
    expect(await laptop.sync()).toBe('merge')
    expect(laptop.matches()).toEqual(['b01', 'b02', 'b03'])
    expect(await phone.sync()).toBe('merge')
    expect(phone.matches()).toEqual(['b01', 'b02', 'b03'])
    // Today's approvals add up across the two: three used, on either device.
    expect(phone.state.approvedToday).toEqual(['b01', 'b02', 'b03'])
    expect(laptop.state).toEqual(phone.state)
  })

  it('the one undo a day is shared: used on the phone, it is used on the laptop', async () => {
    const phone = make()
    const laptop = make()
    phone.deny('b01')
    phone.deny('b02')
    await phone.sync()
    expect(phone.undo()).toBe(true)
    await phone.sync()
    await laptop.sync()
    // The laptop has the building waiting on top, and no undo of its own.
    expect(reopened(laptop.state, NOW)).toBe('b02')
    expect(deck(laptop.state, TEST_BUILDINGS as unknown as Building[], NOW)[0].id).toBe('b02')
    laptop.deny('b05')
    expect(laptop.undo()).toBe(false)

    // Approved there, it stops waiting on the phone.
    laptop.match('b02')
    await laptop.sync()
    await phone.sync()
    expect(reopened(phone.state, NOW)).toBeNull()
    expect(phone.matches()).toEqual(['b02'])
    expect(phone.state.undo).toEqual({ day: phone.state.day, id: 'b02', redone: true })
    await laptop.sync()
    expect(laptop.state).toEqual(phone.state)
  })

  it('syncing again and again changes nothing', async () => {
    const phone = make()
    phone.match('b01')
    await phone.sync()
    const settled: GameState = structuredClone(phone.state)
    await phone.sync()
    await phone.sync()
    expect(phone.state).toEqual(settled)
  })

  it('a reset on the phone empties the laptop too, instead of the laptop bringing it all back', async () => {
    const phone = make()
    const laptop = make()
    phone.match('b01')
    await phone.sync()
    await laptop.sync()
    expect(laptop.matches()).toEqual(['b01'])

    await phone.reset()
    expect(await laptop.sync()).toBe('replace')
    expect(laptop.matches()).toEqual([])
    expect(await phone.sync()).toBe('merge')
    expect(phone.matches()).toEqual([])

    // Both carry on from empty.
    laptop.match('b05')
    await laptop.sync()
    await phone.sync()
    expect(phone.matches()).toEqual(['b05'])
  })

  it("a second account on the same device gets its own game, not the first one's", async () => {
    const shared = make('uid-sam')
    shared.match('b01')
    await shared.sync()

    shared.signInAs('uid-alex')
    expect(await shared.sync()).toBe('replace')
    expect(shared.matches()).toEqual([])
    shared.match('b09')
    await shared.sync()

    // Sam, back on the same device, finds Sam's portfolio; Alex's stayed with Alex.
    shared.signInAs('uid-sam')
    expect(await shared.sync()).toBe('replace')
    expect(shared.matches()).toEqual(['b01'])
    const alexElsewhere = make('uid-alex')
    await alexElsewhere.sync()
    expect(alexElsewhere.matches()).toEqual(['b09'])
  })

  it('progress made before signing in joins the account', async () => {
    const phone = make()
    phone.match('b01')
    await phone.sync()
    const tablet = make() // played signed out, then signed in
    tablet.match('b07')
    expect(await tablet.sync()).toBe('merge')
    expect(tablet.matches()).toEqual(['b01', 'b07'])
  })
})
