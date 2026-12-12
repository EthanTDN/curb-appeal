import { describe, expect, it } from 'vitest'
import raw from '../data/buildings.json'
import { AVATARS } from '../data/avatars'
import { PROFILE_PROMPTS } from '../data/profilePrompts'
import type { Building } from '../data/schema'
import { memoryStorage } from './storage'
import {
  NO_PREFERENCES, PROFILE_KEY, clearProfile, displayName, hasExtra, heightOf, loadProfile, profileProblems, saveProfile,
  type PlayerProfile,
} from './profile'

const all = raw as Building[]
const valid = (): PlayerProfile => ({
  version: 1,
  name: 'Swipe Fan',
  avatar: 'trolley',
  answers: [
    { prompt: 'ideal-neighborhood', answer: 'trolley-line' },
    { prompt: 'dealbreaker', answer: 'blank-walls' },
    { prompt: 'love-language', answer: 'bike-lanes' },
  ],
  lookingFor: { types: ['mixed-use'], heights: ['mid', 'high'], stages: [], extras: ['affordable-homes'] },
})

describe('profile prompts and avatars', () => {
  it('have unique ids, enough choices, and a topic for every answer', () => {
    expect(new Set(PROFILE_PROMPTS.map((p) => p.id)).size).toBe(PROFILE_PROMPTS.length)
    expect(PROFILE_PROMPTS.length).toBeGreaterThanOrEqual(3)
    for (const p of PROFILE_PROMPTS) {
      expect(p.answers.length).toBeGreaterThanOrEqual(4)
      expect(new Set(p.answers.map((a) => a.id)).size).toBe(p.answers.length)
      for (const a of p.answers) expect(a.topic.length).toBeGreaterThan(0)
    }
    expect(AVATARS.length).toBeGreaterThanOrEqual(8)
  })
})

describe('profileProblems', () => {
  it('accepts a valid profile, including no name and no preferences', () => {
    expect(profileProblems(valid())).toEqual([])
    expect(profileProblems({ ...valid(), name: '', lookingFor: NO_PREFERENCES })).toEqual([])
  })

  it('needs three answers from three different prompts, all from the lists', () => {
    const p = valid()
    expect(profileProblems({ ...p, answers: p.answers.slice(0, 2) })).toContain('needs exactly 3 answers')
    expect(profileProblems({ ...p, answers: [p.answers[0], p.answers[0], p.answers[1]] })).toContain('each answer needs a different prompt')
    expect(profileProblems({ ...p, answers: [p.answers[0], p.answers[1], { prompt: 'love-language', answer: 'my own words' }] }))
      .toContain('unknown answer my own words for love-language')
    expect(profileProblems({ ...p, answers: [p.answers[0], p.answers[1], { prompt: 'made-up', answer: 'x' }] })).toContain('unknown prompt made-up')
  })

  it('limits the name and checks the avatar and preferences', () => {
    expect(profileProblems({ ...valid(), name: 'x'.repeat(25) })).toContain('name must be at most 24 characters')
    expect(profileProblems({ ...valid(), name: '  ' + 'x'.repeat(24) + '  ' })).toEqual([])
    expect(profileProblems({ ...valid(), name: 'a\u0007b' })).toContain('name has control characters')
    expect(profileProblems({ ...valid(), avatar: 'selfie' })).toContain('unknown avatar')
    expect(profileProblems({ ...valid(), lookingFor: { ...NO_PREFERENCES, types: ['castle'] } })).toContain('lookingFor.types has unknown or repeated values')
    expect(profileProblems({ ...valid(), lookingFor: { ...NO_PREFERENCES, heights: ['mid', 'mid'] } })).toContain('lookingFor.heights has unknown or repeated values')
    expect(profileProblems(null)).toEqual(['not a profile'])
  })
})

describe('building traits used by "looking for"', () => {
  it('sorts buildings into low-, mid- and high-rise by stories', () => {
    expect([1, 4, 5, 11, 12, 40].map(heightOf)).toEqual(['low', 'low', 'mid', 'mid', 'high', 'high'])
  })

  it('works out the extras from the stats, treating unknown stats as no', () => {
    const b = (stats: Partial<Building['stats']>): Building => ({ ...all[0], stats: { stories: 5, ...stats } })
    expect(hasExtra(b({ homes: 150 }), 'lots-of-homes')).toBe(true)
    expect(hasExtra(b({ homes: 149 }), 'lots-of-homes')).toBe(false)
    expect(hasExtra(b({ homes: 40, affordableHomes: 4 }), 'affordable-homes')).toBe(true)
    expect(hasExtra(b({ homes: 40 }), 'affordable-homes')).toBe(false)
    expect(hasExtra(b({ homes: 100, parkingSpaces: 50 }), 'low-parking')).toBe(true)
    expect(hasExtra(b({ homes: 100, parkingSpaces: 51 }), 'low-parking')).toBe(false)
    expect(hasExtra(b({ homes: 100 }), 'low-parking')).toBe(false)
    expect(hasExtra(b({ parkingSpaces: 0 }), 'low-parking')).toBe(true)
  })
})

describe('saving', () => {
  it('saves, loads and clears a profile, trimming the name', () => {
    const kv = memoryStorage()
    expect(loadProfile(kv)).toBeNull()
    saveProfile(kv, { ...valid(), name: '  Swipe Fan ' })
    expect(loadProfile(kv)).toEqual(valid())
    clearProfile(kv)
    expect(loadProfile(kv)).toBeNull()
  })

  it('refuses to save an invalid profile, and ignores a damaged save', () => {
    const kv = memoryStorage()
    expect(() => saveProfile(kv, { ...valid(), avatar: 'nope' as never })).toThrow('unknown avatar')
    kv.set(PROFILE_KEY, '{not json')
    expect(loadProfile(kv)).toBeNull()
    kv.set(PROFILE_KEY, JSON.stringify({ ...valid(), answers: [] }))
    expect(loadProfile(kv)).toBeNull()
  })

  it('shows a friendly name when none is given', () => {
    expect(displayName({ name: ' ' })).toBe('Anonymous admirer')
    expect(displayName({ name: 'Sam' })).toBe('Sam')
  })
})
