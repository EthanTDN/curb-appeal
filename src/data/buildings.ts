import url from './buildings.json?url'
import type { Building } from './schema'

/**
 * Where the app fetches the building list from. The build gives buildings.json its own
 * hashed file, so the list isn't baked into the main script and can grow to hundreds of
 * buildings. index.html preloads it (see vite.config.ts), which also puts it in the offline cache.
 */
export const buildingsUrl: string = url

/** Fetches the building list. `npm run check-data` validates the file before it ships. */
export async function loadBuildings(fetcher: typeof fetch = fetch): Promise<Building[]> {
  const res = await fetcher(buildingsUrl)
  if (!res.ok) throw new Error(`Could not load the building list (HTTP ${res.status})`)
  const list: unknown = await res.json()
  if (!Array.isArray(list)) throw new Error('The building list is not a list')
  return list as Building[]
}
