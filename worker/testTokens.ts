// Sign-in tokens for tests, signed with key pairs made on the spot. Nothing touches Google.
import type { GetKeys, Jwk } from './verifyIdToken'

export const TEST_PROJECT = 'buildsd-test'
const alg = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } as const
const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')

export interface TokenMaker {
  /** Google's key set as the API will see it. */
  keys: GetKeys
  /** A valid token for this user at this moment, unless `claims` says otherwise. */
  token(user: { uid: string; email?: string; emailVerified?: boolean }, at: Date, claims?: Record<string, unknown>): Promise<string>
}

export async function tokenMaker(kid = 'key-1'): Promise<TokenMaker> {
  const pair = await crypto.subtle.generateKey({ ...alg, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify'])
  const pub = await crypto.subtle.exportKey('jwk', pair.publicKey)
  const jwks: Jwk[] = [{ kid, kty: 'RSA', n: pub.n!, e: pub.e!, alg: 'RS256', use: 'sig' }]
  return {
    keys: async () => jwks,
    async token(user, at, claims = {}) {
      const now = Math.floor(at.getTime() / 1000)
      const head = enc({ alg: 'RS256', kid, typ: 'JWT' })
      const body = enc({
        iss: `https://securetoken.google.com/${TEST_PROJECT}`,
        aud: TEST_PROJECT,
        sub: user.uid,
        email: user.email,
        email_verified: user.emailVerified,
        iat: now - 60,
        auth_time: now - 3600,
        exp: now + 3540,
        ...claims,
      })
      const sig = await crypto.subtle.sign(alg, pair.privateKey, new TextEncoder().encode(`${head}.${body}`))
      return `${head}.${body}.${Buffer.from(sig).toString('base64url')}`
    },
  }
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` })
