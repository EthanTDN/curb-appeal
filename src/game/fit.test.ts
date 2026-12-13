import { describe, expect, it } from 'vitest'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import { ANSWER_STEP, FIT_BONUS, MAX_CHANCE, fitScore, isTheirType, matchChance, profileBoost } from './fit'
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
// Answers this building feels nothing about (it's mid-rise, mixed-use, under construction, with no
// year, in North Park), so only what the player is looking for counts.
const NEUTRAL_ANSWERS = [
  { prompt: 'ideal-neighborhood', answer: 'ocean-breeze' },
  { prompt: 'looking-for-someone', answer: 'public-comment' },
  { prompt: 'way-to-my-heart', answer: 'historic-details' },
]
const profile = (lookingFor: LookingFor, answers = NEUTRAL_ANSWERS): PlayerProfile => ({
  version: 1,
  name: '',
  avatar: 'dog',
  answers,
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

  it('never goes below the normal chance for what you are looking for, and no profile means normal odds', () => {
    for (const r of ['common', 'uncommon', 'rare', 'landmark'] as const) {
      const b = { ...building, rarity: r }
      expect(matchChance(b, profile(lf({ types: ['park'], heights: ['low'] })))).toBe(MATCH_CHANCE[r])
      expect(matchChance(b, profile(NO_PREFERENCES))).toBe(MATCH_CHANCE[r])
      expect(matchChance(b, null)).toBe(MATCH_CHANCE[r])
    }
  })

  it('adds 10% for each answer the building loves and takes 10% off for each it winces at', () => {
    expect(ANSWER_STEP).toBe(0.1)
    // Mixed-use (shops), under construction, 200 homes and 300 parking spaces.
    const loved = [
      { prompt: 'love-language', answer: 'retail' },
      { prompt: 'perfect-sunday', answer: 'crane-watching' },
      { prompt: 'ideal-neighborhood', answer: 'trolley-line' },
    ]
    expect(profileBoost(building, profile(NO_PREFERENCES, loved))).toBeCloseTo(0.3)
    expect(matchChance(building, profile(NO_PREFERENCES, loved))).toBeCloseTo(0.78)
    const winced = [
      { prompt: 'dealbreaker', answer: 'parking-podium' },
      { prompt: 'ideal-neighborhood', answer: 'ocean-breeze' },
      { prompt: 'way-to-my-heart', answer: 'historic-details' },
    ]
    expect(matchChance(building, profile(NO_PREFERENCES, winced))).toBeCloseTo(0.54)
  })

  it('adds the answers to what the player is looking for', () => {
    const loved = [
      { prompt: 'love-language', answer: 'retail' },
      { prompt: 'ideal-neighborhood', answer: 'ocean-breeze' },
      { prompt: 'way-to-my-heart', answer: 'historic-details' },
    ]
    // A perfect fit (25%) and one loved answer (10%): common 60% to 81%.
    expect(matchChance(building, profile(lf({ types: ['mixed-use'] }), loved))).toBeCloseTo(0.81)
  })

  it('tops out at 93% for a common building, and never goes above 95%', () => {
    const loved = [
      { prompt: 'love-language', answer: 'retail' },
      { prompt: 'perfect-sunday', answer: 'crane-watching' },
      { prompt: 'ideal-neighborhood', answer: 'trolley-line' },
    ]
    const best = profile(lf({ types: ['mixed-use'], stages: ['under-construction'] }), loved)
    expect(matchChance(building, best)).toBeCloseTo(0.93)
    // More answers than a profile can hold, only to show the cap.
    const greedy = profile(best.lookingFor, [...loved, { prompt: 'looking-for-someone', answer: 'mixes-it-up' }, { prompt: 'dealbreaker', answer: 'no-retail' }])
    expect(matchChance(building, greedy)).toBe(MAX_CHANCE)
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
