// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { addDays, isDay, monthOf, sanDiegoDay, weekOf } from './time'

describe('sanDiegoDay', () => {
  it("is San Diego's date, not UTC's", () => {
    expect(sanDiegoDay(new Date('2026-12-13T07:59:00Z'))).toBe('2026-12-12') // 11:59pm PST
    expect(sanDiegoDay(new Date('2026-12-13T08:00:00Z'))).toBe('2026-12-13') // midnight PST
  })

  it('follows daylight saving time', () => {
    expect(sanDiegoDay(new Date('2026-07-01T06:59:00Z'))).toBe('2026-06-30') // 11:59pm PDT
    expect(sanDiegoDay(new Date('2026-07-01T07:00:00Z'))).toBe('2026-07-01') // midnight PDT
  })
})

describe('isDay', () => {
  it('accepts real dates only', () => {
    expect(isDay('2026-12-12')).toBe(true)
    expect(isDay('2028-02-29')).toBe(true)
    for (const bad of ['2026-02-30', '2026-13-01', '2026-1-1', '20261212', '2026-12-12T00:00:00Z', '', null, 20261212, undefined]) {
      expect(isDay(bad)).toBe(false)
    }
  })
})

describe('addDays', () => {
  it('crosses months, years and leap days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29')
    expect(addDays('2026-12-12', -30)).toBe('2026-11-12')
    expect(addDays('2026-12-12', 0)).toBe('2026-12-12')
  })
})

describe('weekOf', () => {
  it('runs Monday to Sunday', () => {
    const week = { from: '2026-12-07', to: '2026-12-13' }
    expect(weekOf('2026-12-07')).toEqual(week) // Monday
    expect(weekOf('2026-12-12')).toEqual(week) // Saturday
    expect(weekOf('2026-12-13')).toEqual(week) // Sunday
    expect(weekOf('2026-12-14')).toEqual({ from: '2026-12-14', to: '2026-12-20' })
  })

  it('crosses a year end', () => {
    expect(weekOf('2027-01-01')).toEqual({ from: '2026-12-28', to: '2027-01-03' })
  })
})

describe('monthOf', () => {
  it('covers the whole calendar month', () => {
    expect(monthOf('2026-12-12')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(monthOf('2026-02-10')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(monthOf('2028-02-29')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
    expect(monthOf('2026-04-30')).toEqual({ from: '2026-04-01', to: '2026-04-30' })
  })
})
