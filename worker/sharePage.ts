// The page a shared link to one building points at: /b/<building id>.
//
// Chat apps (Discord, Slack, iMessage) read a link's title, description and picture from the
// page's og: tags without running the game. This small page carries the building's own, then
// sends a person's browser straight on to the game with that building's profile open
// (/?b=<id>). The game's own page is still served as a plain file: no Function runs for it.

import { linkedBuildingId } from '../src/share/link'

/** What a preview needs to know about a building. */
export interface SharedBuilding {
  id: string
  name: string
  neighborhood: string
  bio: string
  photos: { src: string; alt: string }[]
}

const SITE_NAME = 'Curb Appeal'
/** The game's own preview picture (public/og.png), for buildings without a photo that chat apps can load. */
const FALLBACK_IMAGE = { path: '/og.png', type: 'image/png', width: '1200', height: '630', alt: 'Curb Appeal: swipe right on San Diego’s buildings.' }
const MAX_LINE = 200

const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** A bio cut to fit a preview card: whole words, with an ellipsis when something was left off. */
export function previewLine(bio: string, max = MAX_LINE): string {
  const line = bio.replace(/\s+/g, ' ').trim()
  if (line.length <= max) return line
  const cut = line.slice(0, max - 1)
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > max / 2 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:.]+$/, '')}…`
}

/** The id in a share page's path ("/b/lorem-lofts"), or null. Only well-formed ids count. */
export function sharedBuildingId(pathname: string): string | null {
  const match = /^\/b\/([^/]+)\/?$/.exec(pathname)
  // The same rule as the game's own links, so an id is never trusted further than there.
  return match ? linkedBuildingId(`https://x.invalid/?b=${encodeURIComponent(match[1])}`) : null
}

/** The page for one building, as served at `origin`/b/<id>. */
export function sharePageHtml(b: SharedBuilding, origin: string): string {
  const title = `${b.name} on ${SITE_NAME}`
  const line = previewLine(b.bio)
  const here = `${origin}/b/${b.id}`
  const game = `/?b=${b.id}`
  // Only a photo at a full web address can be shown by a chat app.
  const photo = b.photos.find((p) => /^https:\/\//.test(p.src))
  const image = photo
    ? [`<meta property="og:image" content="${esc(photo.src)}">`, `<meta property="og:image:alt" content="${esc(photo.alt)}">`]
    : [
        `<meta property="og:image" content="${esc(origin + FALLBACK_IMAGE.path)}">`,
        `<meta property="og:image:type" content="${FALLBACK_IMAGE.type}">`,
        `<meta property="og:image:width" content="${FALLBACK_IMAGE.width}">`,
        `<meta property="og:image:height" content="${FALLBACK_IMAGE.height}">`,
        `<meta property="og:image:alt" content="${esc(FALLBACK_IMAGE.alt)}">`,
      ]
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(line)}">`,
    '<meta name="theme-color" content="#F2E4CB">',
    '<meta property="og:type" content="website">',
    `<meta property="og:site_name" content="${SITE_NAME}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(line)}">`,
    `<meta property="og:url" content="${esc(here)}">`,
    ...image,
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${esc(title)}">`,
    `<meta name="twitter:description" content="${esc(line)}">`,
    // A person's browser goes straight on to the game. Chat apps stop here and read the tags.
    `<meta http-equiv="refresh" content="0; url=${esc(game)}">`,
    '<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f2e4cb;color:#000;font:1.1rem/1.4 system-ui,sans-serif}a{color:#007000}</style>',
    '</head>',
    '<body>',
    `<p><a href="${esc(game)}">Open ${esc(b.name)} on ${SITE_NAME}</a></p>`,
    `<script>location.replace(${JSON.stringify(game)})</script>`,
    '</body>',
    '</html>',
    '',
  ].join('\n')
}

/**
 * Answers requests for /b/<id>. A building this copy doesn't know (mistyped, or retired) is
 * sent to the game's front page instead, so an old link still opens the game.
 */
export function createSharePage(buildings: SharedBuilding[]) {
  const byId = new Map(buildings.map((b) => [b.id, b]))
  return (request: Request): Response => {
    const url = new URL(request.url)
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
    const id = sharedBuildingId(url.pathname)
    const building = id ? byId.get(id) : undefined
    if (!building) return new Response(null, { status: 302, headers: { Location: `${url.origin}/`, 'Cache-Control': 'no-store' } })
    return new Response(request.method === 'HEAD' ? null : sharePageHtml(building, url.origin), {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' },
    })
  }
}
