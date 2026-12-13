import { describe, expect, it, vi } from 'vitest'
import { memoryStorage, type KeyValue } from '../game/storage'
import { BATCH_SIZE, MAX_PER_REQUEST, OUTBOX_KEY, deviceId, loadOutbox, saveOutbox, type SwipeEvent } from './outbox'
import { RETRY_AFTER_MS, SWIPES_URL, createSender, sendOnLifecycle } from './sender'

const TODAY = '2026-12-12'
const ev = (building: string, day = TODAY): SwipeEvent => ({ building, direction: 'deny', matched: false, day })
const many = (n: number, prefix = 'b') => Array.from({ length: n }, (_, i) => ev(`${prefix}${i}`))

const ok = (accepted = 1) => new Response(JSON.stringify({ accepted }), { status: 200, headers: { 'Content-Type': 'application/json' } })
const status = (code: number) => new Response(JSON.stringify({ error: 'x' }), { status: code })

function setup(respond: (body: { device: string; events: SwipeEvent[] }) => Response | Promise<Response> = () => ok(), kv: KeyValue = memoryStorage()) {
  let time = new Date(2026, 11, 12, 12).getTime()
  const fetchFn = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => respond(JSON.parse(String(init?.body))))
  const sender = createSender({ kv, fetch: fetchFn as unknown as typeof fetch, now: () => new Date(time) })
  const sentEvents = () => fetchFn.mock.calls.map(([, init]) => (JSON.parse(String(init?.body)) as { events: SwipeEvent[] }).events)
  return { kv, sender, fetchFn, sentEvents, advance: (ms: number) => void (time += ms) }
}

describe('sending swipes', () => {
  it('posts the queue with the device id and clears it', async () => {
    const { kv, sender, fetchFn } = setup()
    saveOutbox(kv, [ev('a'), ev('b')])
    await sender.flush()
    expect(fetchFn).toHaveBeenCalledTimes(1)
    const [url, init] = fetchFn.mock.calls[0]
    expect(url).toBe(SWIPES_URL)
    expect(init).toMatchObject({ method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' } })
    expect(JSON.parse(String(init?.body))).toEqual({ device: deviceId(kv), events: [ev('a'), ev('b')] })
    expect(loadOutbox(kv)).toEqual([])
  })

  it("sends a signed-in player's token, so the swipes count once per account", async () => {
    const kv = memoryStorage()
    const fetchFn = vi.fn(async () => ok())
    let token: string | null = 'the-token'
    const sender = createSender({ kv, fetch: fetchFn as unknown as typeof fetch, now: () => new Date(2026, 11, 12, 12), getToken: async () => token })
    saveOutbox(kv, [ev('a')])
    await sender.flush()
    token = null // signed out
    saveOutbox(kv, [ev('b')])
    await sender.flush()
    const headers = fetchFn.mock.calls.map((c) => (c as unknown as [string, RequestInit])[1].headers)
    expect(headers).toEqual([{ 'Content-Type': 'application/json', Authorization: 'Bearer the-token' }, { 'Content-Type': 'application/json' }])
  })

  it('sends by device when the token can not be had', async () => {
    const kv = memoryStorage()
    const fetchFn = vi.fn(async () => ok())
    const sender = createSender({ kv, fetch: fetchFn as unknown as typeof fetch, now: () => new Date(2026, 11, 12, 12), getToken: async () => { throw new Error('offline') } })
    saveOutbox(kv, [ev('a')])
    await sender.flush()
    expect((fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].headers).toEqual({ 'Content-Type': 'application/json' })
    expect(loadOutbox(kv)).toEqual([])
  })

  it('sends nothing when nothing is waiting', async () => {
    const { sender, fetchFn } = setup()
    await sender.flush()
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it(`waits for ${BATCH_SIZE} swipes before sending on its own`, async () => {
    const { kv, sender, fetchFn } = setup()
    for (const e of many(BATCH_SIZE - 1)) sender.record(e)
    expect(fetchFn).not.toHaveBeenCalled()
    expect(loadOutbox(kv)).toHaveLength(BATCH_SIZE - 1)
    sender.record(ev('last'))
    await sender.flush()
    expect(fetchFn).toHaveBeenCalledTimes(1)
    expect(loadOutbox(kv)).toEqual([])
  })

  it('keeps the queue when offline and sends it later', async () => {
    let online = false
    const { kv, sender, sentEvents } = setup(() => {
      if (!online) throw new TypeError('Failed to fetch')
      return ok()
    })
    saveOutbox(kv, [ev('a')])
    await sender.flush()
    expect(loadOutbox(kv)).toEqual([ev('a')])
    online = true
    sender.record(ev('b'))
    await sender.flush()
    expect(sentEvents().at(-1)).toEqual([ev('a'), ev('b')])
    expect(loadOutbox(kv)).toEqual([])
  })

  it('keeps the queue when the server is having trouble', async () => {
    for (const code of [500, 502, 503, 429]) {
      const { kv, sender } = setup(() => status(code))
      saveOutbox(kv, [ev('a')])
      await sender.flush()
      expect(loadOutbox(kv)).toEqual([ev('a')])
    }
  })

  it("after a failure, swiping alone doesn't retry for a minute", async () => {
    const { kv, sender, fetchFn, advance } = setup(() => status(503))
    saveOutbox(kv, many(BATCH_SIZE))
    await sender.flush()
    expect(fetchFn).toHaveBeenCalledTimes(1)
    sender.record(ev('x'))
    sender.record(ev('y'))
    await Promise.resolve()
    expect(fetchFn).toHaveBeenCalledTimes(1)
    advance(RETRY_AFTER_MS)
    sender.record(ev('z'))
    await sender.flush()
    expect(fetchFn.mock.calls.length).toBeGreaterThanOrEqual(2)
    expect(loadOutbox(kv)).toHaveLength(BATCH_SIZE + 3)
  })

  it('stops asking for the rest of the visit where there is no API', async () => {
    for (const respond of [() => status(404), () => status(405), () => new Response('<!doctype html><title>Curb Appeal</title>', { status: 200, headers: { 'Content-Type': 'text/html' } })]) {
      const { kv, sender, fetchFn } = setup(respond)
      saveOutbox(kv, many(BATCH_SIZE))
      await sender.flush()
      sender.record(ev('x'))
      await sender.flush()
      expect(fetchFn).toHaveBeenCalledTimes(1)
      expect(loadOutbox(kv)).toHaveLength(BATCH_SIZE + 1) // kept, in case the API is there next time
    }
  })

  it('drops a batch the API refuses outright, so it can never block the queue', async () => {
    const { kv, sender } = setup(() => status(400))
    saveOutbox(kv, [ev('a')])
    await sender.flush()
    expect(loadOutbox(kv)).toEqual([])
  })

  it(`sends a long queue ${MAX_PER_REQUEST} at a time`, async () => {
    const { kv, sender, sentEvents } = setup()
    saveOutbox(kv, many(MAX_PER_REQUEST + 7))
    await sender.flush()
    expect(sentEvents().map((e) => e.length)).toEqual([MAX_PER_REQUEST, 7])
    expect(loadOutbox(kv)).toEqual([])
  })

  it('drops swipes that are too old to count, without a request', async () => {
    const { kv, sender, fetchFn, sentEvents } = setup()
    saveOutbox(kv, [ev('old', '2026-12-01')])
    await sender.flush()
    expect(fetchFn).not.toHaveBeenCalled()
    expect(kv.get(OUTBOX_KEY)).toBeNull()

    saveOutbox(kv, [ev('old', '2026-12-01'), ev('yesterday', '2026-12-11'), ev('today')])
    await sender.flush()
    expect(sentEvents()).toEqual([[ev('yesterday', '2026-12-11'), ev('today')]])
  })

  it('makes one request at a time', async () => {
    let release!: (r: Response) => void
    const { kv, sender, fetchFn } = setup(() => new Promise<Response>((resolve) => (release = resolve)))
    saveOutbox(kv, [ev('a')])
    const first = sender.flush()
    const second = sender.flush()
    await Promise.resolve()
    expect(fetchFn).toHaveBeenCalledTimes(1)
    release(ok())
    await Promise.all([first, second])
    expect(loadOutbox(kv)).toEqual([])
  })

  it("doesn't lose a swipe made while a request is in flight", async () => {
    let release!: (r: Response) => void
    let calls = 0
    const { kv, sender, sentEvents } = setup(() => (++calls === 1 ? new Promise<Response>((resolve) => (release = resolve)) : ok()))
    saveOutbox(kv, [ev('a')])
    const flushing = sender.flush()
    await Promise.resolve()
    sender.record(ev('during'))
    release(ok())
    await flushing
    expect(sentEvents()).toEqual([[ev('a')], [ev('during')]])
    expect(loadOutbox(kv)).toEqual([])
  })

  it('keeps the queue small where it can never be sent', async () => {
    const { kv, sender } = setup(() => status(404))
    saveOutbox(kv, [ev('ancient', '2026-11-01'), ...many(BATCH_SIZE)])
    await sender.flush()
    sender.record(ev('new'))
    expect(loadOutbox(kv).map((e) => e.building)).not.toContain('ancient')
  })
})

describe('sendOnLifecycle', () => {
  it('sends at launch and each time the app is hidden', () => {
    const flush = vi.fn(async () => {})
    const doc = document.implementation.createHTMLDocument()
    let visibility = 'visible'
    Object.defineProperty(doc, 'visibilityState', { get: () => visibility })
    const stop = sendOnLifecycle({ record: () => {}, flush }, doc)
    expect(flush).toHaveBeenCalledTimes(1)
    doc.dispatchEvent(new Event('visibilitychange'))
    expect(flush).toHaveBeenCalledTimes(1) // still visible
    visibility = 'hidden'
    doc.dispatchEvent(new Event('visibilitychange'))
    expect(flush).toHaveBeenCalledTimes(2)
    stop()
    doc.dispatchEvent(new Event('visibilitychange'))
    expect(flush).toHaveBeenCalledTimes(2)
  })
})
