import { describe, expect, it } from 'vitest'
import { browserAddress, buildingLink, displayAddress, gameLink, linkedBuildingId, sharePageLink, withBuilding } from './link'

const site = 'https://curb-appeal.buildsd.org/'

describe('linkedBuildingId', () => {
  it('reads the building from ?b=', () => {
    expect(linkedBuildingId(`${site}?b=lorem-lofts`)).toBe('lorem-lofts')
    expect(linkedBuildingId(`${site}?utm_source=discord&b=tower-9#top`)).toBe('tower-9')
  })

  it('is null when there is no building, or it is not shaped like an id', () => {
    expect(linkedBuildingId(site)).toBeNull()
    expect(linkedBuildingId(`${site}?b=`)).toBeNull()
    expect(linkedBuildingId(`${site}?b=Lorem%20Lofts`)).toBeNull()
    expect(linkedBuildingId(`${site}?b=<script>`)).toBeNull()
    expect(linkedBuildingId(`${site}?b=${'a'.repeat(81)}`)).toBeNull()
    expect(linkedBuildingId('not an address')).toBeNull()
  })
})

describe('withBuilding', () => {
  it('adds, changes and removes the building, keeping the rest of the address', () => {
    expect(withBuilding(site, 'lorem-lofts')).toBe(`${site}?b=lorem-lofts`)
    expect(withBuilding(`${site}?b=lorem-lofts`, 'tower-9')).toBe(`${site}?b=tower-9`)
    expect(withBuilding(`${site}?b=lorem-lofts`, null)).toBe(site)
    expect(withBuilding(`${site}?utm_source=discord&b=lorem-lofts`, null)).toBe(`${site}?utm_source=discord`)
    expect(withBuilding(site, null)).toBe(site)
  })
})

describe('buildingLink', () => {
  it('is the page address with only the building on it', () => {
    expect(buildingLink(`${site}?utm_source=discord&b=old#x`, 'lorem-lofts')).toBe(`${site}?b=lorem-lofts`)
    expect(buildingLink('https://example.pages.dev/game/index.html', 'tower-9')).toBe('https://example.pages.dev/game/index.html?b=tower-9')
  })

  it('round-trips through linkedBuildingId', () => {
    expect(linkedBuildingId(buildingLink(site, 'lorem-lofts'))).toBe('lorem-lofts')
  })
})

describe('sharePageLink', () => {
  it("is the building's share page at the top of the site, whatever the page address carries", () => {
    expect(sharePageLink(site, 'lorem-lofts')).toBe('https://curb-appeal.buildsd.org/b/lorem-lofts')
    expect(sharePageLink(`${site}?utm_source=discord&b=old#x`, 'tower-9')).toBe('https://curb-appeal.buildsd.org/b/tower-9')
    expect(sharePageLink('http://localhost:4173/index.html', 'tower-9')).toBe('http://localhost:4173/b/tower-9')
  })
})

describe('gameLink', () => {
  it("is the game's address with nothing else on it", () => {
    expect(gameLink(`${site}?b=lorem-lofts&utm_source=discord#top`)).toBe(site)
    expect(gameLink(site)).toBe(site)
    expect(gameLink('https://example.pages.dev/game/index.html?b=x')).toBe('https://example.pages.dev/game/index.html')
  })
})

describe('browserAddress', () => {
  it('rewrites the address bar without loading a page', () => {
    const before = browserAddress.href()
    browserAddress.replace(withBuilding(before, 'lorem-lofts'))
    expect(linkedBuildingId(browserAddress.href())).toBe('lorem-lofts')
    browserAddress.replace(before)
    expect(browserAddress.href()).toBe(before)
  })
})

describe('displayAddress', () => {
  it('writes an address the way people do', () => {
    expect(displayAddress('https://curb-appeal.buildsd.org/')).toBe('curb-appeal.buildsd.org')
    expect(displayAddress('https://buildsd.org/curb-appeal/')).toBe('buildsd.org/curb-appeal')
    expect(displayAddress('http://localhost:4173/')).toBe('localhost:4173')
  })
})
