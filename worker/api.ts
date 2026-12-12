// The Curb Appeal API: anonymous swipe tallies. Design and decisions are in API.md.
//
// createApi() returns a plain (request, env, ctx) handler that uses only web standards plus a
// D1 database, so it runs as a Cloudflare Pages Function (functions/api/[[path]].ts), as a
// Worker, and in the tests under Node.
import { schemaKeeper, type D1 } from './db'
import { playerHash } from './hash'
import { MAX_BODY_BYTES, cleaner, parseSwipes, storeSwipes } from './swipes'
import { sanDiegoDay } from './time'

export interface Env {
  /** The D1 database binding. */
  DB?: D1
  /** A long random secret, used to hash player ids before they are stored. */
  HASH_SECRET?: string
}

export interface Ctx {
  waitUntil(promise: Promise<unknown>): void
}

export interface BuildingInfo {
  id: string
  neighborhood: string
  landUse: string
}

export interface ApiOptions {
  /** The current building list. Swipes on anything else are dropped. */
  buildings: readonly BuildingInfo[]
  now?: () => Date
}

export type Api = (request: Request, env: Env, ctx: Ctx) => Promise<Response>

export const MIN_SECRET_LENGTH = 16

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  })
}

/** Reads a JSON body without ever holding more than `limit` bytes. */
export async function readJson(request: Request, limit: number): Promise<{ ok: true; value: unknown } | { ok: false; status: 400 | 413 }> {
  if (Number(request.headers.get('content-length') ?? 0) > limit) return { ok: false, status: 413 }
  const reader = request.body?.getReader()
  if (!reader) return { ok: false, status: 400 }
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      return { ok: false, status: 413 }
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let at = 0
  for (const c of chunks) {
    bytes.set(c, at)
    at += c.byteLength
  }
  try {
    return { ok: true, value: JSON.parse(new TextDecoder().decode(bytes)) }
  } catch {
    return { ok: false, status: 400 }
  }
}

export function createApi(options: ApiOptions): Api {
  const now = options.now ?? (() => new Date())
  const buildingIds = new Set(options.buildings.map((b) => b.id))
  const ensureSchema = schemaKeeper()
  const cleanUp = cleaner()

  async function postSwipes(request: Request, db: D1, secret: string, ctx: Ctx): Promise<Response> {
    const body = await readJson(request, MAX_BODY_BYTES)
    if (!body.ok) return json({ error: body.status === 413 ? 'too-large' : 'bad-request' }, body.status)
    const time = now()
    const today = sanDiegoDay(time)
    const parsed = parseSwipes(body.value, today, (id) => buildingIds.has(id))
    if (!parsed.ok) return json({ error: 'bad-request' }, 400)

    const player = await playerHash(secret, 'device', parsed.device)
    const accepted = await storeSwipes(db, player, parsed.events)
    // Housekeeping runs after the response has gone out, and never fails the request.
    ctx.waitUntil(cleanUp(db, today, Math.floor(time.getTime() / 1000)).catch((e) => console.error('cleanup failed', e)))
    return json({ accepted })
  }

  return async function api(request, env, ctx) {
    const route = new URL(request.url).pathname.replace(/\/+$/, '')
    if (route !== '/api/swipes') return json({ error: 'not-found' }, 404)
    if (request.method !== 'POST') return json({ error: 'method-not-allowed' }, 405, { Allow: 'POST' })

    // Without a database and a real secret, store nothing at all.
    const db = env.DB
    const secret = env.HASH_SECRET
    if (!db || !secret || secret.length < MIN_SECRET_LENGTH) return json({ error: 'not-configured' }, 503)

    try {
      await ensureSchema(db)
      return await postSwipes(request, db, secret, ctx)
    } catch (e) {
      console.error('api error', e)
      return json({ error: 'server-error' }, 500)
    }
  }
}
