// Verifies Firebase ID tokens for the future API Worker (see "Signed-in players" in API.md).
// Uses only Web Crypto, which Cloudflare Workers, browsers and Node all have, so it needs no
// Firebase Admin SDK, no service account and no extra dependency.
//
// Checks follow Firebase's "verify ID tokens using a third-party JWT library" rules:
// RS256 signature from one of Google's securetoken keys, aud = project id,
// iss = https://securetoken.google.com/<project id>, exp in the future, iat and auth_time in
// the past, and a non-empty sub of at most 128 characters.

export const GOOGLE_KEYS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'

export interface Jwk {
  kid: string
  kty: string
  n: string
  e: string
  alg?: string
  use?: string
}

export interface VerifiedUser {
  uid: string
  email?: string
  emailVerified?: boolean
}

export type VerifyResult = { ok: true; user: VerifiedUser } | { ok: false; reason: string }

export interface VerifyOptions {
  projectId: string
  keys: readonly Jwk[]
  /** Current time in seconds; defaults to the real clock. */
  now?: number
  /** Allowance for small clock differences between Google and the server, in seconds. */
  clockSkewSeconds?: number
}

const fail = (reason: string): VerifyResult => ({ ok: false, reason })

function base64UrlBytes(s: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('not base64url')
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function base64UrlJson(s: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(new TextDecoder().decode(base64UrlBytes(s)))
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

export async function verifyIdToken(token: string, opts: VerifyOptions): Promise<VerifyResult> {
  const parts = token.split('.')
  if (parts.length !== 3) return fail('malformed')
  const [h, p, sig] = parts
  const header = base64UrlJson(h)
  const payload = base64UrlJson(p)
  if (!header || !payload) return fail('malformed')

  // Signature first: nothing in the payload is trusted until it checks out.
  if (header.alg !== 'RS256') return fail('wrong-algorithm')
  const jwk = opts.keys.find((k) => k.kid === header.kid)
  if (typeof header.kid !== 'string' || !jwk) return fail('unknown-key')
  let signature: Uint8Array<ArrayBuffer>
  try {
    signature = base64UrlBytes(sig)
  } catch {
    return fail('malformed')
  }
  const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
  let valid = false
  try {
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, algorithm, false, ['verify'])
    valid = await crypto.subtle.verify(algorithm, key, signature, new TextEncoder().encode(`${h}.${p}`))
  } catch {
    valid = false
  }
  if (!valid) return fail('bad-signature')

  const now = opts.now ?? Math.floor(Date.now() / 1000)
  const skew = opts.clockSkewSeconds ?? 30
  if (payload.aud !== opts.projectId) return fail('wrong-audience')
  if (payload.iss !== `https://securetoken.google.com/${opts.projectId}`) return fail('wrong-issuer')
  if (!isNum(payload.exp) || payload.exp <= now - skew) return fail('expired')
  if (!isNum(payload.iat) || payload.iat > now + skew) return fail('issued-in-future')
  if (!isNum(payload.auth_time) || payload.auth_time > now + skew) return fail('signed-in-in-future')
  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) return fail('bad-subject')

  const user: VerifiedUser = { uid: payload.sub }
  if (typeof payload.email === 'string') user.email = payload.email
  if (typeof payload.email_verified === 'boolean') user.emailVerified = payload.email_verified
  return { ok: true, user }
}

/** After a failed request for Google's keys, how long before asking again. */
export const KEYS_RETRY_MS = 60_000
/** How long past their max-age the last good keys are still used while Google can't be reached. */
export const KEYS_STALE_MS = 3_600_000

/**
 * Fetches Google's public keys and keeps them for as long as the response's
 * Cache-Control max-age allows (Google rotates them every few hours). Pass `refresh` when a
 * token names a key that isn't in the kept set, in case Google has just rotated; refreshes
 * are at most a minute apart, so made-up key ids can't cause a request each.
 *
 * If Google can't be reached, the last good keys are used for up to KEYS_STALE_MS past their
 * max-age, so one failed request doesn't sign everyone out, and Google is asked again at most
 * once every KEYS_RETRY_MS, so an outage doesn't add a slow outbound request to every call.
 */
export function googleKeys(fetchFn: typeof fetch = (...args) => fetch(...args), clock: () => number = Date.now) {
  let cached: { keys: Jwk[]; until: number; fetchedAt: number } | null = null
  let failed: { at: number; error: unknown } | null = null
  const stale = () => (cached && clock() < cached.until + KEYS_STALE_MS ? cached.keys : null)
  return async function getKeys(refresh = false): Promise<Jwk[]> {
    if (cached && clock() < cached.until && !(refresh && clock() - cached.fetchedAt >= KEYS_RETRY_MS)) return cached.keys
    if (failed && clock() - failed.at < KEYS_RETRY_MS) {
      const kept = stale()
      if (kept) return kept
      throw failed.error
    }
    try {
      const res = await fetchFn(GOOGLE_KEYS_URL)
      if (!res.ok) throw new Error(`Google keys request failed: ${res.status}`)
      const body = (await res.json()) as { keys?: Jwk[] }
      const keys = Array.isArray(body.keys) ? body.keys : []
      const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1] ?? 0)
      cached = { keys, until: clock() + maxAge * 1000, fetchedAt: clock() }
      failed = null
      return keys
    } catch (error) {
      failed = { at: clock(), error }
      const kept = stale()
      if (kept) return kept
      throw error
    }
  }
}

export type GetKeys = (refresh?: boolean) => Promise<Jwk[]>

/**
 * Reads the signed-in player from a request's "Authorization: Bearer <Firebase ID token>".
 * Returns null for no token, a token that fails any check, or keys that can't be fetched:
 * callers treat all of those as "not signed in".
 */
export function tokenReader(getKeys: GetKeys, nowSeconds: () => number = () => Math.floor(Date.now() / 1000)) {
  return async function signedInUser(request: Request, projectId: string | undefined): Promise<VerifiedUser | null> {
    const token = /^Bearer\s+(\S+)$/i.exec(request.headers.get('Authorization') ?? '')?.[1]
    if (!token || !projectId) return null
    try {
      let result = await verifyIdToken(token, { projectId, keys: await getKeys(), now: nowSeconds() })
      if (!result.ok && result.reason === 'unknown-key') {
        result = await verifyIdToken(token, { projectId, keys: await getKeys(true), now: nowSeconds() })
      }
      return result.ok ? result.user : null
    } catch {
      return null
    }
  }
}
