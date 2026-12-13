// Sends queued swipes to POST /api/swipes. Never gets in the game's way: failures are kept
// for later, and where there is no API at all (a preview, a plain static host) it stops asking.
import type { KeyValue } from '../game/storage'
import { BATCH_SIZE, MAX_PER_REQUEST, deviceId, fresh, loadOutbox, saveOutbox, withSwipe, withoutSent, type SwipeEvent } from './outbox'

export const SWIPES_URL = '/api/swipes'
/** After a failed send, swipes alone don't trigger another try for this long. */
export const RETRY_AFTER_MS = 60_000

export interface SwipeSender {
  /** Queues a swipe, and sends the queue once enough are waiting. */
  record(event: SwipeEvent): void
  /** Sends whatever is waiting now: at launch, and when the app is hidden or closed. */
  flush(): Promise<void>
}

export interface SenderOptions {
  kv: KeyValue
  fetch?: typeof fetch
  now?: () => Date
  url?: string
  /**
   * The signed-in player's token, or null. With one, the API counts the swipes once per
   * account instead of once per device (API.md).
   */
  getToken?: () => Promise<string | null>
}

type Outcome = 'sent' | 'refused' | 'retry-later' | 'no-api'

export function createSender({ kv, fetch: fetchFn = (...args) => fetch(...args), now = () => new Date(), url = SWIPES_URL, getToken }: SenderOptions): SwipeSender {
  let sending: Promise<void> | null = null
  let noApi = false
  let retryAt = 0

  async function post(events: SwipeEvent[]): Promise<Outcome> {
    let res: Response
    try {
      // A token that can't be had (offline, signed out) just means the swipes count by device.
      const token = getToken ? await getToken().catch(() => null) : null
      res = await fetchFn(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ device: deviceId(kv), events }),
        keepalive: true, // lets the request finish after the page is hidden or closed
      })
    } catch {
      return 'retry-later' // offline
    }
    if (res.status === 400 || res.status === 413) return 'refused' // these would never be accepted
    if (res.status === 404 || res.status === 405 || res.status === 501) return 'no-api'
    if (!res.ok) return 'retry-later'
    // A static host can answer 200 with a web page. Only the API's own reply counts.
    const body: unknown = await res.json().catch(() => null)
    return typeof (body as { accepted?: unknown } | null)?.accepted === 'number' ? 'sent' : 'no-api'
  }

  async function sendAll(): Promise<void> {
    for (;;) {
      const queue = fresh(loadOutbox(kv), now())
      const batch = queue.slice(0, MAX_PER_REQUEST)
      if (batch.length === 0) {
        saveOutbox(kv, queue)
        return
      }
      const outcome = await post(batch)
      if (outcome === 'sent' || outcome === 'refused') {
        // Read the queue again: the player may have swiped while the request was in flight.
        saveOutbox(kv, withoutSent(fresh(loadOutbox(kv), now()), batch))
        continue
      }
      if (outcome === 'no-api') noApi = true
      else retryAt = now().getTime() + RETRY_AFTER_MS
      return
    }
  }

  function flush(): Promise<void> {
    if (noApi) return Promise.resolve()
    sending ??= sendAll().finally(() => {
      sending = null
    })
    return sending
  }

  return {
    record(event) {
      // Dropping stale swipes here too keeps the queue small where it can never be sent.
      const queue = withSwipe(fresh(loadOutbox(kv), now()), event)
      saveOutbox(kv, queue)
      if (queue.length >= BATCH_SIZE && now().getTime() >= retryAt) void flush()
    },
    flush,
  }
}

/** Sends at launch and whenever the app is hidden or closed. Returns a function that stops listening. */
export function sendOnLifecycle(sender: SwipeSender, doc: Document = document): () => void {
  const onHide = () => {
    if (doc.visibilityState === 'hidden') void sender.flush()
  }
  doc.addEventListener('visibilitychange', onHide)
  void sender.flush()
  return () => doc.removeEventListener('visibilitychange', onHide)
}
