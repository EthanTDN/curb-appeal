// Links that open one building's profile: https://curb-appeal.buildsd.org/?b=<building id>

export const LINK_PARAM = 'b'

/** The building id a page address asks for ("?b=lorem-lofts"), or null. Only well-formed ids count. */
export function linkedBuildingId(pageUrl: string): string | null {
  let id: string | null
  try {
    id = new URL(pageUrl).searchParams.get(LINK_PARAM)
  } catch {
    return null
  }
  return id && id.length <= 80 && /^[a-z0-9-]+$/.test(id) ? id : null
}

/**
 * `pageUrl` pointing at building `id`, or at no building when `id` is null. Anything else in
 * the address (other parameters, the path) is kept.
 */
export function withBuilding(pageUrl: string, id: string | null): string {
  const url = new URL(pageUrl)
  if (id) url.searchParams.set(LINK_PARAM, id)
  else url.searchParams.delete(LINK_PARAM)
  return url.href
}

/** The link to post somewhere else: the page's address with nothing on it but the building. */
export function buildingLink(pageUrl: string, id: string): string {
  const url = new URL(pageUrl)
  url.search = ''
  url.hash = ''
  return withBuilding(url.href, id)
}

/**
 * The link to post where the site has share pages (/b/<id>, answered by worker/sharePage.ts):
 * chat apps preview it with the building's own name and line, and it opens the game on that
 * building. The site must be served from the top of its address, which Cloudflare Pages does.
 */
export function sharePageLink(pageUrl: string, id: string): string {
  return new URL(`/b/${id}`, pageUrl).href
}

/** The game's own address, to pass on to a friend: nothing on it about a building or anything else. */
export function gameLink(pageUrl: string): string {
  const url = new URL(pageUrl)
  url.search = ''
  url.hash = ''
  return url.href
}

/** An address as people write it: "curb-appeal.buildsd.org", no https:// or closing slash. */
export function displayAddress(link: string): string {
  const url = new URL(link)
  return `${url.host}${url.pathname}`.replace(/\/+$/, '')
}

/** The page's address, read and rewritten without loading anything. */
export interface Address {
  href(): string
  replace(url: string): void
  /** Calls `fn` when the browser has moved through its history (Back, Forward). Returns how to stop. */
  onMove?(fn: () => void): () => void
}

export const browserAddress: Address = {
  href: () => window.location.href,
  replace(url) {
    try {
      window.history.replaceState(window.history.state, '', url)
    } catch {
      // Some embedded frames refuse; the game works the same, the address just doesn't follow.
    }
  },
  onMove(fn) {
    window.addEventListener('popstate', fn)
    return () => window.removeEventListener('popstate', fn)
  },
}
