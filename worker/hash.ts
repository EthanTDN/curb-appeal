// Players are stored as a keyed hash, never as the id itself. Without the server's secret
// nobody can turn a stored hash back into a device id or account id, or check a guess.

export type PlayerKind = 'device' | 'account'

const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')

/** HMAC-SHA256 of "<kind>:<id>", so a device id can never collide with an account id. */
export async function playerHash(secret: string, kind: PlayerKind, id: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(`${kind}:${id}`)))
}
