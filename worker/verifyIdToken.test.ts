// @vitest-environment node
// Tokens here are signed with key pairs made on the spot, so the tests never touch the network.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { GOOGLE_KEYS_URL, googleKeys, verifyIdToken, type Jwk } from './verifyIdToken'

const PROJECT = 'buildsd-test'
const NOW = 1_800_000_000
const alg = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } as const
const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')

let googleKey: CryptoKeyPair
let otherKey: CryptoKeyPair
let keys: Jwk[]

async function makePair() {
  return crypto.subtle.generateKey({ ...alg, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify'])
}

beforeAll(async () => {
  googleKey = await makePair()
  otherKey = await makePair()
  const pub = await crypto.subtle.exportKey('jwk', googleKey.publicKey)
  keys = [{ kid: 'key-1', kty: 'RSA', n: pub.n!, e: pub.e!, alg: 'RS256', use: 'sig' }]
})

const goodClaims = () => ({
  iss: `https://securetoken.google.com/${PROJECT}`,
  aud: PROJECT,
  sub: 'user-123',
  user_id: 'user-123',
  email: 'fan@example.com',
  email_verified: true,
  iat: NOW - 60,
  auth_time: NOW - 3600,
  exp: NOW + 3540,
})

async function sign(claims: object, opts: { kid?: string; algName?: string; key?: CryptoKey } = {}) {
  const head = enc({ alg: opts.algName ?? 'RS256', kid: opts.kid ?? 'key-1', typ: 'JWT' })
  const body = enc(claims)
  const sig = await crypto.subtle.sign(alg, opts.key ?? googleKey.privateKey, new TextEncoder().encode(`${head}.${body}`))
  return `${head}.${body}.${Buffer.from(sig).toString('base64url')}`
}

const verify = (token: string, now = NOW) => verifyIdToken(token, { projectId: PROJECT, keys, now })

describe('verifyIdToken', () => {
  it('accepts a valid token and returns the user', async () => {
    expect(await verify(await sign(goodClaims()))).toEqual({
      ok: true,
      user: { uid: 'user-123', email: 'fan@example.com', emailVerified: true },
    })
  })

  it('rejects a token signed by a different key, even with a known key id', async () => {
    expect(await verify(await sign(goodClaims(), { key: otherKey.privateKey }))).toEqual({ ok: false, reason: 'bad-signature' })
  })

  it('rejects a token whose claims were changed after signing', async () => {
    const [h, , s] = (await sign(goodClaims())).split('.')
    const forged = `${h}.${enc({ ...goodClaims(), sub: 'someone-else' })}.${s}`
    expect(await verify(forged)).toEqual({ ok: false, reason: 'bad-signature' })
  })

  it('rejects unknown key ids and other algorithms', async () => {
    expect(await verify(await sign(goodClaims(), { kid: 'key-9' }))).toEqual({ ok: false, reason: 'unknown-key' })
    expect(await verify(await sign(goodClaims(), { algName: 'HS256' }))).toEqual({ ok: false, reason: 'wrong-algorithm' })
    const unsigned = `${enc({ alg: 'none', kid: 'key-1' })}.${enc(goodClaims())}.`
    expect(await verify(unsigned)).toEqual({ ok: false, reason: 'wrong-algorithm' })
  })

  it('rejects tokens for another Firebase project', async () => {
    expect(await verify(await sign({ ...goodClaims(), aud: 'other-project' }))).toEqual({ ok: false, reason: 'wrong-audience' })
    expect(await verify(await sign({ ...goodClaims(), iss: 'https://securetoken.google.com/other-project' }))).toEqual({ ok: false, reason: 'wrong-issuer' })
  })

  it('checks the times, allowing 30 seconds of clock difference', async () => {
    const token = await sign(goodClaims())
    expect((await verify(token, NOW + 3540 + 29)).ok).toBe(true)
    expect(await verify(token, NOW + 3540 + 31)).toEqual({ ok: false, reason: 'expired' })
    expect(await verify(await sign({ ...goodClaims(), iat: NOW + 120 }))).toEqual({ ok: false, reason: 'issued-in-future' })
    expect(await verify(await sign({ ...goodClaims(), auth_time: NOW + 120 }))).toEqual({ ok: false, reason: 'signed-in-in-future' })
    expect(await verify(await sign({ ...goodClaims(), exp: undefined }))).toEqual({ ok: false, reason: 'expired' })
  })

  it('requires a user id of 1 to 128 characters', async () => {
    expect(await verify(await sign({ ...goodClaims(), sub: '' }))).toEqual({ ok: false, reason: 'bad-subject' })
    expect(await verify(await sign({ ...goodClaims(), sub: 'x'.repeat(129) }))).toEqual({ ok: false, reason: 'bad-subject' })
    expect((await verify(await sign({ ...goodClaims(), sub: 'x'.repeat(128) }))).ok).toBe(true)
  })

  it('rejects garbage without throwing', async () => {
    for (const bad of ['', 'abc', 'a.b', 'a.b.c.d', '!!.@@.##', `${enc({ alg: 'RS256', kid: 'key-1' })}.not-json.sig`, `${enc([1])}.${enc(goodClaims())}.sig`]) {
      expect(await verify(bad)).toEqual({ ok: false, reason: 'malformed' })
    }
    const [h, p] = (await sign(goodClaims())).split('.')
    expect(await verify(`${h}.${p}.***`)).toEqual({ ok: false, reason: 'malformed' })
    expect(await verify(`${h}.${p}.AAAA`)).toEqual({ ok: false, reason: 'bad-signature' })
  })
})

describe('googleKeys', () => {
  const response = (maxAge: number) =>
    new Response(JSON.stringify({ keys: [{ kid: 'k', kty: 'RSA', n: 'n', e: 'AQAB' }] }), {
      headers: { 'cache-control': `public, max-age=${maxAge}, must-revalidate, no-transform` },
    })

  it('fetches Google’s keys once and reuses them until max-age runs out', async () => {
    let t = 0
    const fetchFn = vi.fn(async () => response(600))
    const getKeys = googleKeys(fetchFn as unknown as typeof fetch, () => t)
    expect(await getKeys()).toEqual([{ kid: 'k', kty: 'RSA', n: 'n', e: 'AQAB' }])
    expect(fetchFn).toHaveBeenCalledWith(GOOGLE_KEYS_URL)
    t = 599_000
    await getKeys()
    expect(fetchFn).toHaveBeenCalledTimes(1)
    t = 600_000
    await getKeys()
    expect(fetchFn).toHaveBeenCalledTimes(2)
  })

  it('does not cache when there is no max-age, and reports failures', async () => {
    const fetchFn = vi.fn(async () => new Response('{"keys":[]}'))
    const getKeys = googleKeys(fetchFn as unknown as typeof fetch, () => 0)
    await getKeys()
    await getKeys()
    expect(fetchFn).toHaveBeenCalledTimes(2)
    const failing = googleKeys((async () => new Response('nope', { status: 503 })) as unknown as typeof fetch)
    await expect(failing()).rejects.toThrow('503')
  })

  it('keeps using the last good keys for a while when Google can\'t be reached, and retries at most once a minute', async () => {
    let t = 0
    let up = true
    const fetchFn = vi.fn(async () => (up ? response(600) : new Response('down', { status: 503 })))
    const getKeys = googleKeys(fetchFn as unknown as typeof fetch, () => t)
    const first = await getKeys()
    up = false
    t = 600_000 // expired: asks again, fails, and carries on with what it had
    expect(await getKeys()).toEqual(first)
    expect(fetchFn).toHaveBeenCalledTimes(2)
    t = 630_000 // a burst of signed-in requests doesn't send one to Google each
    expect(await getKeys()).toEqual(first)
    expect(await getKeys(true)).toEqual(first)
    expect(fetchFn).toHaveBeenCalledTimes(2)
    t = 660_000
    expect(await getKeys()).toEqual(first)
    expect(fetchFn).toHaveBeenCalledTimes(3)
    // Not for ever: an hour after the keys ran out, they are no longer trusted.
    t = 600_000 + 3_600_000
    await expect(getKeys()).rejects.toThrow('503')
    up = true
    t += 60_000
    expect(await getKeys()).toEqual(first)
  })

  it('does not ask Google on every request while it is down and nothing is kept', async () => {
    let t = 0
    const fetchFn = vi.fn(async () => new Response('down', { status: 503 }))
    const getKeys = googleKeys(fetchFn as unknown as typeof fetch, () => t)
    await expect(getKeys()).rejects.toThrow('503')
    await expect(getKeys()).rejects.toThrow()
    await expect(getKeys(true)).rejects.toThrow()
    expect(fetchFn).toHaveBeenCalledTimes(1)
    t = 60_000
    await expect(getKeys()).rejects.toThrow('503')
    expect(fetchFn).toHaveBeenCalledTimes(2)
  })
})
