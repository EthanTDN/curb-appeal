// The Curb Appeal API: anonymous swipe tallies, and saved progress for signed-in players.
// Design and decisions are in API.md.
//
// createApi() returns a plain (request, env, ctx) handler that uses only web standards plus a
// D1 database, so it runs as a Cloudflare Pages Function (functions/api/[[path]].ts), as a
// Worker, and in the tests under Node.
import { schemaKeeper, type D1 } from './db'
import { playerHash } from './hash'
import { TTL_SECONDS, leaderboardJson, parseQuery } from './leaderboard'
import { MAX_PROGRESS_BYTES, loadProfileRecord, loadProgress, parseEpoch, parseProgress, resetProgress, saveProfileRecord, saveProgress } from './progress'
import { MAX_BODY_BYTES, cleaner, parseSwipes, storeSwipes } from './swipes'
import { isTeamMember, teamStats } from './team'
import { parseProfileRecord, type ProfileRecord } from '../src/game/profile'
import { sanDiegoDay } from './time'
import { googleKeys, tokenReader, type GetKeys } from './verifyIdToken'

export interface Env {
  /** The D1 database binding. */
  DB?: D1
  /** A long random secret, used to hash player ids before they are stored. */
  HASH_SECRET?: string
  /** BuildSD's Firebase project id. Without it nobody counts as signed in. */
  FIREBASE_PROJECT_ID?: string
  /** Who may see team stats: comma-separated emails (verified ones only) and/or Firebase user ids. */
  TEAM_EMAILS?: string
  TEAM_UIDS?: string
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
  /**
   * Every building id that has ever shipped, retired ones included (src/data/building-ids.json).
   * Saved progress may mention any of these. Defaults to the current list.
   */
  knownIds?: readonly string[]
  now?: () => Date
  /** Google's public keys for checking sign-in tokens; tests pass their own. */
  keys?: GetKeys
}

export type Api = (request: Request, env: Env, ctx: Ctx) => Promise<Response>

export const MIN_SECRET_LENGTH = 16

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  })
}

/**
 * True when the request says its body is JSON. Browsers send a cross-site POST without asking
 * first only for text/plain, form and multipart bodies; application/json makes them ask, and
 * this API never says yes. So requiring it stops another site from posting through its
 * visitors' browsers (the app always sends application/json).
 */
export function isJsonRequest(request: Request): boolean {
  const type = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
  return type === 'application/json'
}

/** Reads a JSON body without ever holding more than `limit` bytes. */
export async function readJson(request: Request, limit: number): Promise<{ ok: true; value: unknown } | { ok: false; status: 400 | 413 }> {
  if (!isJsonRequest(request)) return { ok: false, status: 400 }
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
  const knownIds = new Set([...buildingIds, ...(options.knownIds ?? [])])
  const ensureSchema = schemaKeeper()
  const cleanUp = cleaner()
  const signedInUser = tokenReader(options.keys ?? googleKeys(), () => Math.floor(now().getTime() / 1000))

  /** What every handler gets. */
  interface Call {
    request: Request
    env: Env
    db: D1
    secret: string
    ctx: Ctx
  }

  /** The signed-in account's hash, or null when the request has no valid sign-in token. */
  async function accountHash({ request, env, secret }: Call): Promise<string | null> {
    const user = await signedInUser(request, env.FIREBASE_PROJECT_ID)
    return user ? playerHash(secret, 'account', user.uid) : null
  }

  const signInRequired = () => json({ error: 'sign-in-required' }, 401, { 'Cache-Control': 'private, no-store' })
  const personal = (body: unknown) => json(body, 200, { 'Cache-Control': 'private, no-store' })
  /** A reply only mentions the dating profile when the account has a record of one. */
  const withProfile = (record: ProfileRecord | null) => (record ? { profile: record } : {})

  async function postSwipes(call: Call): Promise<Response> {
    const { request, db, secret, ctx } = call
    const body = await readJson(request, MAX_BODY_BYTES)
    if (!body.ok) return json({ error: body.status === 413 ? 'too-large' : 'bad-request' }, body.status)
    const time = now()
    const today = sanDiegoDay(time)
    const parsed = parseSwipes(body.value, today, (id) => buildingIds.has(id))
    if (!parsed.ok) return json({ error: 'bad-request' }, 400)

    // A signed-in player's swipes count once per account, whichever device they come from.
    const player = (await accountHash(call)) ?? (await playerHash(secret, 'device', parsed.device))
    const accepted = await storeSwipes(db, player, parsed.events)
    // Housekeeping runs after the response has gone out, and never fails the request.
    ctx.waitUntil(cleanUp(db, today, Math.floor(time.getTime() / 1000)).catch((e) => console.error('cleanup failed', e)))
    return json({ accepted })
  }

  async function getLeaderboard({ request, db }: Call): Promise<Response> {
    const query = parseQuery(new URL(request.url).searchParams)
    if (!query.ok) return json({ error: 'bad-request' }, 400)
    const time = now()
    const body = await leaderboardJson(db, options.buildings, query.period, query.which, time, sanDiegoDay(time))
    // Browsers may reuse it for half as long as the server does.
    return new Response(body, {
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${TTL_SECONDS[query.which] / 2}` },
    })
  }

  async function getTeamStats({ request, env, db }: Call): Promise<Response> {
    // To anyone who isn't on the team this address doesn't exist.
    const user = await signedInUser(request, env.FIREBASE_PROJECT_ID)
    if (!user || !isTeamMember(user, env)) return json({ error: 'not-found' }, 404)
    const query = parseQuery(new URL(request.url).searchParams)
    if (!query.ok) return json({ error: 'bad-request' }, 400)
    const time = now()
    return json(await teamStats(db, query.period, query.which, time, sanDiegoDay(time)), 200, { 'Cache-Control': 'private, no-store' })
  }

  async function getProgress(call: Call): Promise<Response> {
    const player = await accountHash(call)
    if (!player) return signInRequired()
    return personal({ ...(await loadProgress(call.db, player)), ...withProfile(await loadProfileRecord(call.db, player)) })
  }

  async function putProgress(call: Call): Promise<Response> {
    const player = await accountHash(call)
    if (!player) return signInRequired()
    const body = await readJson(call.request, MAX_PROGRESS_BYTES)
    if (!body.ok) return json({ error: body.status === 413 ? 'too-large' : 'bad-request' }, body.status)
    const time = now()
    const sent = (body.value ?? {}) as { progress?: unknown; epoch?: unknown; profile?: unknown }
    const progress = parseProgress(sent.progress, sanDiegoDay(time), (id) => knownIds.has(id))
    const epoch = parseEpoch(sent.epoch)
    // The dating profile is optional: a device that never had one sends nothing.
    const hasProfile = sent.profile !== undefined && sent.profile !== null
    const profile = hasProfile ? parseProfileRecord(sent.profile, time) : null
    if (!progress || !epoch.ok || (hasProfile && !profile)) return json({ error: 'bad-request' }, 400)
    const saved = await saveProgress(call.db, player, progress, epoch.epoch, Math.floor(time.getTime() / 1000))
    return personal({ ...saved, ...withProfile(await saveProfileRecord(call.db, player, profile)) })
  }

  async function deleteProgress(call: Call): Promise<Response> {
    const player = await accountHash(call)
    if (!player) return signInRequired()
    return personal({ progress: null, epoch: await resetProgress(call.db, player, Math.floor(now().getTime() / 1000)) })
  }

  type Handler = (call: Call) => Promise<Response>
  const routes = new Map<string, Map<string, Handler>>([
    ['/api/swipes', new Map([['POST', postSwipes]])],
    ['/api/leaderboard', new Map([['GET', getLeaderboard]])],
    ['/api/team-stats', new Map([['GET', getTeamStats]])],
    ['/api/progress', new Map([['GET', getProgress], ['PUT', putProgress], ['DELETE', deleteProgress]])],
  ])

  return async function api(request, env, ctx) {
    const methods = routes.get(new URL(request.url).pathname.replace(/\/+$/, ''))
    if (!methods) return json({ error: 'not-found' }, 404)
    const handler = methods.get(request.method)
    if (!handler) return json({ error: 'method-not-allowed' }, 405, { Allow: [...methods.keys()].join(', ') })

    // Without a database and a real secret, store nothing at all.
    const db = env.DB
    const secret = env.HASH_SECRET
    if (!db || !secret || secret.length < MIN_SECRET_LENGTH) return json({ error: 'not-configured' }, 503)

    try {
      await ensureSchema(db)
      return await handler({ request, env, db, secret, ctx })
    } catch (e) {
      console.error('api error', e)
      return json({ error: 'server-error' }, 500)
    }
  }
}
