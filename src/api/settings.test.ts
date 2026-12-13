import { describe, expect, it } from 'vitest'
import { apiEnabled } from './settings'

describe('apiEnabled', () => {
  it('is on unless the build says off', () => {
    expect(apiEnabled({})).toBe(true)
    expect(apiEnabled({ VITE_API: '' })).toBe(true)
    expect(apiEnabled({ VITE_API: 'on' })).toBe(true)
    expect(apiEnabled({ VITE_API: 'off' })).toBe(false)
    expect(apiEnabled({ VITE_API: ' OFF ' })).toBe(false)
  })
})
