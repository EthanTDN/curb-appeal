// Cloudflare Pages runs this for every request under /api/. All the logic is in worker/api.ts.
import buildings from '../../src/data/buildings.json'
import { createApi, type Ctx, type Env } from '../../worker/api'

const api = createApi({ buildings })

export const onRequest = (context: { request: Request; env: Env; waitUntil: Ctx['waitUntil'] }): Promise<Response> =>
  api(context.request, context.env, context)
