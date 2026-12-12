import { describe, expect, it } from 'vitest'
import raw from '../data/buildings.json'
import type { Building } from '../data/schema'
import { FIT_BONUS, fitScore, isTheirType, matchChance } from './fit'
import { MATCH_CHANCE, newState, swipe } from './game'
import { NO_PREFERENCES, type LookingFor, type PlayerProfile } from './profile'

const all = raw as Building[]
const building: Building = {
  ...all[0],
  id: 'fit-test',
  rarity: 'common',
  landUse: 'mixed-use',
  status: 'under-construction',
  stats: { stories: 8, homes: 200, affordableHomes: 20, parkingSpaces: 300 },
}
const lf = (over: Partial<LookingFor>): LookingFor => ({ ...NO_PREFERENCES, ...over })
const profile = (lookingFor: LookingFor): PlayerProfile => ({
  version: 1,
  name: '',
  avatar: 'dog',
  answers: [
    { prompt: 'ideal-neighborhood', answer: 'trolley-line' },
    { prompt: 'dealbreaker', answer: 'blank-walls' },
    { prompt: 'love-language', answer: 'bike-lanes' },
  ],
  lookingFor,
})

describe('fitScore', () => {
  it('scores each kind of preference', () => {
    expect(fitScore(building, lf({ types: ['mixed-use', 'civic'] }))).toBe(1)
    expect(fitScore(building, lf({ types: ['residential'] }))).toBe(0)
    expect(fitScore(building, lf({ heights: ['mid'] }))).toBe(1)
    expect(fitScore(building, lf({ heights: ['low', 'high'] }))).toBe(0)
    expect(fitScore(building, lf({ stages: ['under-construction'] }))).toBe(1)
    expect(fitScore(building, lf({ stages: ['complete'] }))).toBe(0)
  })

  it('counts extras by the share the building has', () => {
    expect(fitScore(building, lf({ extras: ['lots-of-homes', 'affordable-homes'] }))).toBe(1)
    expect(fitScore(building, lf({ extras: ['lots-of-homes', 'low-parking'] }))).toBe(0.5)
  })

  it('averages the groups the player filled in, ignoring empty ones', () => {
    expect(fitScore(building, lf({ types: ['mixed-use'], heights: ['high'] }))).toBe(0.5)
    expect(fitScore(building, lf({ types: ['mixed-use'], heights: ['mid'], stages: ['proposed'], extras: ['low-parking', 'lots-of-homes'] }))).toBeCloseTo(0.625)
  })

  it('is 0 with no preferences', () => {
    expect(fitScore(building, NO_PREFERENCES)).toBe(0)
  })
})

describe('matchChance', () => {
  it('raises the chance by at most 25%, e.g. common 60% to 75%', () => {
    expect(FIT_BONUS).toBe(0.25)
    expect(matchChance(building, profile(lf({ types: ['mixed-use'] })))).toBeCloseTo(0.75)
    expect(matchChance(building, profile(lf({ types: ['mixed-use'], heights: ['high'] })))).toBeCloseTo(0.675)
    expect(matchChance({ ...building, rarity: 'landmark' }, profile(lf({ types: ['mixed-use'] })))).toBeCloseTo(0.125)
  })

  it('never goes below the normal chance, and no profile means normal odds', () => {
    for (const r of ['common', 'uncommon', 'rare', 'landmark'] as const) {
      const b = { ...building, rarity: r }
      expect(matchChance(b, profile(lf({ types: ['park'], heights: ['low'] })))).toBe(MATCH_CHANCE[r])
      expect(matchChance(b, profile(NO_PREFERENCES))).toBe(MATCH_CHANCE[r])
      expect(matchChance(b, null)).toBe(MATCH_CHANCE[r])
    }
  })

  it('is what swipe uses when the app passes it', () => {
    const now = new Date('2026-12-12T09:00:00')
    const roll = () => 0.7 // between 60% and 75%
    const plain = swipe(newState(now), building, 'approve', now, roll)
    const boosted = swipe(newState(now), building, 'approve', now, roll, matchChance(building, profile(lf({ types: ['mixed-use'] }))))
    expect(plain.ok && plain.matched).toBe(false)
    expect(boosted.ok && boosted.matched).toBe(true)
  })
})

describe('isTheirType', () => {
  it('needs a profile and a fit of at least 75%', () => {
    expect(isTheirType(building, profile(lf({ types: ['mixed-use'] })))).toBe(true)
    expect(isTheirType(building, profile(lf({ types: ['mixed-use'], heights: ['high'] })))).toBe(false)
    expect(isTheirType(building, profile(NO_PREFERENCES))).toBe(false)
    expect(isTheirType(building, null)).toBe(false)
  })
})
