import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import { Facade } from './Facade'

const base = (raw as Building[])[0]
const drawn = (over: Partial<Building>) => render(<Facade building={{ ...base, ...over, stats: { ...base.stats, ...over.stats } }} />).container

describe('Facade', () => {
  it('puts a cross sign on healthcare buildings only', () => {
    expect(drawn({ landUse: 'healthcare' }).querySelector('[data-sign="cross"]')).not.toBeNull()
    expect(drawn({ landUse: 'civic' }).querySelector('[data-sign="cross"]')).toBeNull()
  })

  it('keeps the sign on the wall of a one-story building', () => {
    const sign = drawn({ landUse: 'healthcare', stats: { stories: 1 } }).querySelector('[data-sign="cross"] rect')!
    expect(Number(sign.getAttribute('y')) + Number(sign.getAttribute('height'))).toBeLessThanOrEqual(226)
  })
})
