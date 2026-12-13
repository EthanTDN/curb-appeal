// Cloudflare Pages runs this for /b/<building id>, the address a shared link to one building
// points at. All the logic is in worker/sharePage.ts.
import buildings from '../../src/data/buildings.json'
import { createSharePage } from '../../worker/sharePage'

const sharePage = createSharePage(buildings)

export const onRequest = (context: { request: Request }): Response => sharePage(context.request)
