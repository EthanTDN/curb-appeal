import { describe, expect, it } from 'vitest'
import raw from './buildings.json'
import { validateBuilding, validateBuildings } from './schema'

const good = raw[0]

describe('buildings.json', () => {
  it('every building is valid and ids are unique', () => {
    expect(validateBuildings(raw)).toEqual([])
  })

  it('has at least 10 buildings', () => {
    expect(raw.length).toBeGreaterThanOrEqual(10)
  })

  it('sample buildings are clearly marked as made up', () => {
    for (const b of raw.filter((x) => x.placeholder)) {
      expect(b.address).toMatch(/sample/i)
    }
  })
})

describe('validateBuilding', () => {
  it('accepts a valid building', () => {
    expect(validateBuilding(good)).toEqual([])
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
