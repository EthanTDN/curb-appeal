// A real local D1 database for tests: the same SQLite engine and API that Cloudflare runs,
// started in-process by Miniflare. Nothing here touches the network or a Cloudflare account.
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import type { Api, BuildingInfo, Ctx, Env } from './api'
import type { D1 } from './db'

export interface TestDb {
  db: D1
  /** Drops every table, so each test starts from an empty database. */
  reset(): Promise<void>
  stop(): Promise<void>
}

export async function startTestDb(): Promise<TestDb> {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: 'export default { fetch() { return new Response(null, { status: 404 }) } }',
      d1Databases: ['DB'],
    }),
  )
  const db = (await mf.getD1Database('DB')) as unknown as D1
  return {
    db,
    async reset() {
      const tables = await db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'`).all<{ name: string }>()
      if (tables.results.length) await db.batch(tables.results.map((t) => db.prepare(`DROP TABLE "${t.name}"`)))
    },
    stop: () => mf.dispose(),
  }
}

export const TEST_SECRET = 'test-secret-0123456789abcdef'

/** Sixty made-up buildings, enough to go past the daily limit of 40. */
export const TEST_BUILDINGS: BuildingInfo[] = Array.from({ length: 60 }, (_, i) => ({
  id: `b${String(i + 1).padStart(2, '0')}`,
  neighborhood: ['North Park', 'Hillcrest', 'Barrio Logan'][i % 3],
  landUse: ['residential', 'mixed-use', 'civic', 'park'][i % 4],
}))

export const DEVICE_A = '11111111-1111-4111-8111-111111111111'
export const DEVICE_B = '22222222-2222-4222-8222-222222222222'

/** Calls the API the way Cloudflare would, and lets tests wait for work done after the response. */
export function caller(api: Api, env: Env) {
  const background: Promise<unknown>[] = []
  const ctx: Ctx = { waitUntil: (p) => void background.push(p) }
  return {
    async request(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
      const init: RequestInit = { method, headers: { ...headers } }
      if (body !== undefined) {
        init.body = typeof body === 'string' ? body : JSON.stringify(body)
        ;(init.headers as Record<string, string>)['Content-Type'] = 'application/json'
      }
      const res = await api(new Request(`https://curb-appeal.test${path}`, init), env, ctx)
      const text = await res.text()
      let data: unknown = null
      try {
        data = JSON.parse(text)
      } catch {
        // not JSON: leave data as null
      }
      return { status: res.status, headers: res.headers, data: data as Record<string, unknown> }
    },
    /** Waits for everything passed to waitUntil so far. */
    async settled() {
      await Promise.all(background.splice(0))
    },
  }
}
