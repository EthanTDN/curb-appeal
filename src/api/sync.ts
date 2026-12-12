// Keeps a signed-in player's progress in step with their BuildSD account, through
// GET/PUT/DELETE /api/progress (see "Signed-in players" in API.md). The merging itself is in
// src/game/merge.ts, which the API uses too.
import type { GameState } from '../game/game'
import { looksValid, type KeyValue } from '../game/storage'

/** Which account this device last synced with, and what it knew then. */
export const SYNC_KEY = 'curb-appeal:sync'
export const PROGRESS_URL = '/api/progress'

interface Meta {
  uid: string
  /** The account's reset count at the last sync; null before the first. */
  epoch: number | null
  /** The player reset their progress and the account hasn't been told yet. */
  reset?: true
}

export type SyncOutcome =
  /** Combine this with what's on the device (mergeProgress). */
  | { status: 'merge'; progress: GameState }
  /** Show exactly this instead of what's on the device; null means the account has nothing saved. */
  | { status: 'replace'; progress: GameState | null }
  /** Couldn't reach the API. Worth trying again later. */
  | { status: 'failed' }
  /** There is no account API here (a plain static host, or sign-in isn't set up on the server). */
  | { status: 'off' }

export interface ProgressSync {
  sync(uid: string, local: GameState, options?: { keepalive?: boolean }): Promise<SyncOutcome>
  /**
   * Call after "Reset progress" on a signed-in device: removes the account's saved game, so it
   * doesn't come straight back. Remembered on the device until the API has heard it.
   */
  reset(uid: string): Promise<void>
}

export interface SyncOptions {
  kv: KeyValue
  getToken: () => Promise<string | null>
  fetch?: typeof fetch
  url?: string
}

function readMeta(kv: KeyValue): Meta | null {
  try {
    const m = JSON.parse(kv.get(SYNC_KEY) ?? 'null') as Meta | null
    if (m && typeof m.uid === 'string' && (m.epoch === null || Number.isInteger(m.epoch))) return m
  } catch {
    // unreadable: treat this device as never synced
  }
  return null
}

type Reply = { ok: true; progress: GameState | null; epoch: number; replaced: boolean } | { ok: false; outcome: 'failed' | 'off' }

export function createSync({ kv, getToken, fetch: fetchFn = (...args) => fetch(...args), url = PROGRESS_URL }: SyncOptions): ProgressSync {
  let off = false
  // Goes up at every reset, so a reply to a request sent before the reset is thrown away.
  let generation = 0

  async function call(method: 'GET' | 'PUT' | 'DELETE', body?: unknown, keepalive = false): Promise<Reply> {
    let res: Response
    try {
      const token = await getToken()
      if (!token) return { ok: false, outcome: 'failed' }
      res = await fetchFn(url, {
        method,
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store',
        keepalive,
      })
    } catch {
      return { ok: false, outcome: 'failed' } // offline
    }
    // 4xx: this server will never take the request (no API, sign-in not set up, or a save it
    // refuses). Stop asking for the rest of the visit rather than retry forever.
    if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) return { ok: false, outcome: 'off' }
    if (!res.ok) return { ok: false, outcome: 'failed' }
    // A static host can answer 200 with a web page. Only the API's own reply counts.
    const reply = (await res.json().catch(() => null)) as { progress?: unknown; epoch?: unknown; replaced?: unknown } | null
    if (!reply || typeof reply.epoch !== 'number' || (reply.progress !== null && !looksValid(reply.progress))) return { ok: false, outcome: 'off' }
    return { ok: true, progress: reply.progress as GameState | null, epoch: reply.epoch, replaced: reply.replaced === true }
  }

  const stop = (reply: { outcome: 'failed' | 'off' }): SyncOutcome => {
    if (reply.outcome === 'off') off = true
    return { status: reply.outcome }
  }

  return {
    async sync(uid, local, { keepalive = false } = {}) {
      if (off) return { status: 'off' }
      const started = generation
      const stale = () => started !== generation
      let meta = readMeta(kv)

      if (meta?.uid === uid && meta.reset) {
        const gone = await call('DELETE')
        if (stale()) return { status: 'failed' }
        if (!gone.ok) return stop(gone)
        meta = { uid, epoch: gone.epoch }
        kv.set(SYNC_KEY, JSON.stringify(meta))
      }

      if (meta && meta.uid !== uid) {
        // This device last followed another account, and what's on it is that account's game
        // (already saved there). Take the new account's game as it is instead of mixing them.
        const theirs = await call('GET')
        if (stale()) return { status: 'failed' }
        if (!theirs.ok) return stop(theirs)
        kv.set(SYNC_KEY, JSON.stringify({ uid, epoch: theirs.epoch } satisfies Meta))
        return { status: 'replace', progress: theirs.progress }
      }

      const saved = await call('PUT', { progress: local, epoch: meta?.epoch ?? null }, keepalive)
      if (stale()) return { status: 'failed' }
      if (!saved.ok) return stop(saved)
      kv.set(SYNC_KEY, JSON.stringify({ uid, epoch: saved.epoch } satisfies Meta))
      if (saved.replaced || !saved.progress) return { status: 'replace', progress: saved.progress }
      return { status: 'merge', progress: saved.progress }
    },

    async reset(uid) {
      generation++
      const before = readMeta(kv)
      kv.set(SYNC_KEY, JSON.stringify({ uid, epoch: before?.uid === uid ? before.epoch : null, reset: true } satisfies Meta))
      if (off) return
      const mine = generation
      const gone = await call('DELETE')
      if (mine !== generation) return // reset again meanwhile: that one will finish the job
      if (gone.ok) kv.set(SYNC_KEY, JSON.stringify({ uid, epoch: gone.epoch } satisfies Meta))
      else if (gone.outcome === 'off') off = true
    },
  }
}
