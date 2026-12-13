import { describe, expect, it } from 'vitest'
import raw from './buildings.json'
import fixture from '../test/buildings.json'
import { validateBuilding, validateBuildings, type Building } from './schema'

const good = fixture[0]

// The real list. Everything else in the tests uses the fixed samples in src/test/buildings.json,
// so these few checks are the only ones that change when buildings are added.
describe('buildings.json', () => {
  it('every building is valid and ids are unique', () => {
    expect(validateBuildings(raw)).toEqual([])
  })

  it('has at least one building', () => {
    expect(raw.length).toBeGreaterThanOrEqual(1)
  })

  it('sample buildings are clearly marked as made up', () => {
    for (const b of (raw as Building[]).filter((x) => x.placeholder)) {
      expect(b.address).toMatch(/sample/i)
    }
  })
})

describe('the test buildings (src/test/buildings.json)', () => {
  it('are valid', () => {
    expect(validateBuildings(fixture)).toEqual([])
  })

  it('are all marked as made up, so they can never be mistaken for real ones', () => {
    for (const b of fixture) {
      expect(b.placeholder).toBe(true)
      expect(b.address).toMatch(/sample/i)
      expect(b.articleUrl).toBe('https://example.com/')
    }
  })

  it('are still the ten the tests were written against', () => {
    expect(fixture.map((b) => b.id)).toEqual([
      'jacaranda-flats', 'the-placeholder', 'lorem-lofts', 'ipsum-commons', 'sample-point',
      'mockingbird-market-hall', 'draft-plaza-library', 'test-fit-terrace', 'the-stand-in', 'old-example-bank',
    ])
  })
})

describe('validateBuilding', () => {
  it('accepts a valid building', () => {
    expect(validateBuilding(good)).toEqual([])
  })

  it('lets the architect and developer be left out, but not be empty', () => {
    const { architect: _architect, ...unnamed } = good
    expect(validateBuilding(unnamed)).toEqual([])
    expect(validateBuilding({ ...good, architect: ' ' }).join()).toMatch(/architect must be text if given/)
    expect(validateBuilding({ ...good, developer: '' }).join()).toMatch(/developer must be text if given/)
  })

  it('reports missing and malformed fields', () => {
    const errors = validateBuilding({ ...good, name: '', landUse: 'castle', stats: { stories: 0 }, prompts: [] })
    expect(errors.join('\n')).toMatch(/name is required/)
    expect(errors.join('\n')).toMatch(/landUse/)
    expect(errors.join('\n')).toMatch(/stories/)
    expect(errors.join('\n')).toMatch(/prompts/)
  })

  it('requires a credit on every photo', () => {
    const errors = validateBuilding({ ...good, photos: [{ src: 'a.jpg', alt: 'A building', credit: '' }] })
    expect(errors).toHaveLength(1)
  })

  it('rejects more affordable homes than homes', () => {
    const errors = validateBuilding({ ...good, stats: { stories: 3, homes: 5, affordableHomes: 6 } })
    expect(errors.join()).toMatch(/affordableHomes/)
  })

  it('catches duplicate ids', () => {
    expect(validateBuildings([good, good]).join()).toMatch(/duplicate/)
  })
})
