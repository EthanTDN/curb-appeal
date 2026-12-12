// @vitest-environment node
import { describe, expect, it } from 'vitest'
import raw from '../src/test/buildings.json'
import { createSharePage, previewLine, sharePageHtml, sharedBuildingId, type SharedBuilding } from './sharePage'

const buildings = raw as SharedBuilding[]
const [first] = buildings
const SITE = 'https://curb-appeal.test'
const sharePage = createSharePage(buildings)
const get = (path: string, method = 'GET') => sharePage(new Request(SITE + path, { method }))

/** The content of a page's meta tag, with HTML's escapes undone. */
function meta(html: string, name: string): string | null {
  const found = new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)">`).exec(html)
  return found ? found[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') : null
}

describe('sharedBuildingId', () => {
  it('reads the id from /b/<id>, with or without a closing slash', () => {
    expect(sharedBuildingId('/b/lorem-lofts')).toBe('lorem-lofts')
    expect(sharedBuildingId('/b/lorem-lofts/')).toBe('lorem-lofts')
  })

  it('takes nothing that is not a well-formed id', () => {
    for (const path of ['/b/', '/b', '/', '/b/a/b', '/b/Lorem', '/b/a_b', '/b/%3Cscript%3E', '/b/..', `/b/${'a'.repeat(81)}`, '/x/lorem-lofts']) {
      expect(sharedBuildingId(path), path).toBeNull()
    }
  })
})

describe('previewLine', () => {
  it('leaves a short bio alone, on one line', () => {
    expect(previewLine('Six storeys.\n  Brick, mostly. ')).toBe('Six storeys. Brick, mostly.')
  })

  it('cuts a long bio at a word and says more was left off', () => {
    const line = previewLine(`${'word '.repeat(60)}end`, 50)
    expect(line.length).toBeLessThanOrEqual(50)
    expect(line).toMatch(/word…$/)
    expect(previewLine(`${'word, '.repeat(60)}`, 30)).toMatch(/word…$/)
  })

  it('cuts mid-word only when there is no sensible place to break', () => {
    expect(previewLine('a'.repeat(300), 20)).toBe(`${'a'.repeat(19)}…`)
  })
})

describe('the share page', () => {
  it("carries the building's name and line where chat apps read them", async () => {
    const res = get(`/b/${first.id}`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8')
    const html = await res.text()
    expect(meta(html, 'og:title')).toBe(`${first.name} on Curb Appeal`)
    expect(meta(html, 'twitter:title')).toBe(`${first.name} on Curb Appeal`)
    expect(meta(html, 'og:description')).toBe(previewLine(first.bio))
    expect(meta(html, 'twitter:description')).toBe(previewLine(first.bio))
    expect(meta(html, 'og:url')).toBe(`${SITE}/b/${first.id}`)
    expect(meta(html, 'og:site_name')).toBe('Curb Appeal')
    expect(meta(html, 'twitter:card')).toBe('summary_large_image')
    expect(html).toContain(`<title>${first.name} on Curb Appeal</title>`)
  })

  it("sends a person's browser on to the game with that building open", async () => {
    const html = await get(`/b/${first.id}`).text()
    expect(html).toContain(`<meta http-equiv="refresh" content="0; url=/?b=${first.id}">`)
    expect(html).toContain(`<script>location.replace("/?b=${first.id}")</script>`)
    // And a plain link, for a browser that does neither.
    expect(html).toContain(`<a href="/?b=${first.id}">Open ${first.name} on Curb Appeal</a>`)
  })

  it("uses the game's own picture for a building without a photo, at a full address", async () => {
    const html = await get(`/b/${first.id}`).text()
    expect(meta(html, 'og:image')).toBe(`${SITE}/og.png`)
    expect(meta(html, 'og:image:width')).toBe('1200')
    expect(meta(html, 'og:image:height')).toBe('630')
  })

  it("uses the building's first photo that has a full address, with its description", () => {
    const withPhotos: SharedBuilding = {
      ...first,
      photos: [
        { src: 'photos/local.jpg', alt: 'A file only the game can load' },
        { src: 'https://photos.example/jacaranda.jpg', alt: 'Jacaranda Flats from the street' },
      ],
    }
    const html = sharePageHtml(withPhotos, SITE)
    expect(meta(html, 'og:image')).toBe('https://photos.example/jacaranda.jpg')
    expect(meta(html, 'og:image:alt')).toBe('Jacaranda Flats from the street')
    // The fallback picture's size is not claimed for a photo.
    expect(meta(html, 'og:image:width')).toBeNull()
    expect(meta(html, 'og:image:type')).toBeNull()
  })

  it('escapes names and bios, so text from the building list can never become markup', () => {
    const tricky: SharedBuilding = { ...first, name: 'The "Best" <Tower> & Co', bio: 'Views </title><script>alert(1)</script> & "more"' }
    const html = sharePageHtml(tricky, SITE)
    expect(html).not.toContain('<script>alert')
    expect(html).not.toContain('<Tower>')
    expect(meta(html, 'og:title')).toBe('The "Best" <Tower> & Co on Curb Appeal')
    expect(meta(html, 'og:description')).toBe('Views </title><script>alert(1)</script> & "more"')
    // Exactly one script: the redirect.
    expect(html.match(/<script>/g)).toHaveLength(1)
  })

  it('sends a link to an unknown or malformed building to the front page', () => {
    for (const path of ['/b/no-such-building', '/b/%3Cscript%3E', '/b/', '/b/a/b']) {
      const res = get(path)
      expect(res.status, path).toBe(302)
      expect(res.headers.get('location'), path).toBe(`${SITE}/`)
    }
  })

  it('answers HEAD without a body, and refuses anything that is not a read', async () => {
    const head = get(`/b/${first.id}`, 'HEAD')
    expect(head.status).toBe(200)
    expect(await head.text()).toBe('')
    expect(get(`/b/${first.id}`, 'POST').status).toBe(405)
  })

  it('has a page for every sample building, each with its own address', async () => {
    const urls = await Promise.all(buildings.map(async (b) => meta(await get(`/b/${b.id}`).text(), 'og:url')))
    expect(new Set(urls).size).toBe(buildings.length)
  })
})
