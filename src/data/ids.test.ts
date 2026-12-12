import { describe, expect, it } from 'vitest'
import raw from './buildings.json'
import registry from './building-ids.json'
import { checkIds, registerNewIds, type IdRegistry } from './ids'

describe('checkIds', () => {
  const reg: IdRegistry = { 'lorem-lofts': 'active', 'old-example-bank': 'active', 'the-demolished': 'retired' }

  it('passes when every building is registered and every active id still exists', () => {
    expect(checkIds(['lorem-lofts', 'old-example-bank'], reg)).toEqual([])
  })

  it('asks for a new id to be registered', () => {
    const errors = checkIds(['lorem-lofts', 'old-example-bank', 'brand-new-tower'], reg)
    expect(errors).toHaveLength(1)
    expect(errors[0]).toMatch(/brand-new-tower: new id.*--register/)
  })

  it('catches a renamed or deleted building', () => {
    const errors = checkIds(['lorem-lofts', 'old-example-bank-building'], reg)
    expect(errors.some((e) => /old-example-bank: in building-ids\.json but missing/.test(e))).toBe(true)
  })

  it('allows a building to be removed once its id is marked retired', () => {
    expect(checkIds(['lorem-lofts'], { ...reg, 'old-example-bank': 'retired' })).toEqual([])
  })

  it('refuses to reuse a retired id', () => {
    const errors = checkIds(['lorem-lofts', 'old-example-bank', 'the-demolished'], reg)
    expect(errors).toHaveLength(1)
    expect(errors[0]).toMatch(/the-demolished: .*never reused/)
  })

  it('rejects anything other than active or retired', () => {
    expect(checkIds(['lorem-lofts'], { 'lorem-lofts': 'paused' } as unknown as IdRegistry)[0]).toMatch(/"active" or "retired"/)
  })
})

describe('registerNewIds', () => {
  it('adds new ids as active and leaves existing entries alone', () => {
    const reg: IdRegistry = { 'lorem-lofts': 'active', 'the-demolished': 'retired' }
    expect(registerNewIds(['lorem-lofts', 'the-demolished', 'brand-new-tower'], reg)).toEqual({
      'lorem-lofts': 'active',
      'the-demolished': 'retired',
      'brand-new-tower': 'active',
    })
    expect(reg).toEqual({ 'lorem-lofts': 'active', 'the-demolished': 'retired' })
  })
})

describe('building-ids.json', () => {
  it('agrees with buildings.json', () => {
    expect(checkIds((raw as { id: string }[]).map((b) => b.id), registry as IdRegistry)).toEqual([])
  })
})
