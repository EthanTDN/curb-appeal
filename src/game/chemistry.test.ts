import { describe, expect, it } from 'vitest'
import raw from '../test/buildings.json'
import { PROFILE_PROMPTS } from '../data/profilePrompts'
import type { Building } from '../data/schema'
import { TASTES } from '../data/tastes'
import { BAYFRONT, COASTAL, TRAITS, answerFeelings, chemistry, feelingAbout, hasTrait } from './chemistry'
import { NO_PREFERENCES, type PlayerProfile } from './profile'

const all = raw as Building[]
const base: Building = { ...all[0], id: 'chem-test', neighborhood: 'North Park', landUse: 'residential', status: 'proposed', stats: { stories: 5 } }
const with_ = (over: Partial<Building>): Building => ({ ...base, ...over, stats: { ...base.stats, ...over.stats } })
const profile = (answers: [string, string][]): PlayerProfile => ({
  version: 1,
  name: '',
  avatar: 'dog',
  answers: answers.map(([prompt, answer]) => ({ prompt, answer })),
  lookingFor: NO_PREFERENCES,
})

describe('the tastes', () => {
  const answerIds = PROFILE_PROMPTS.flatMap((p) => p.answers.map((a) => a.id))

  it('cover every profile answer, and nothing else', () => {
    expect(Object.keys(TASTES).sort()).toEqual([...answerIds].sort())
  })

  it('give every answer something a building can love, and use only known traits', () => {
    for (const [id, taste] of Object.entries(TASTES)) {
      expect(taste.loves.length, id).toBeGreaterThan(0)
      for (const t of [...taste.loves, ...(taste.winces ?? [])]) expect(TRAITS, `${id}: ${t}`).toContain(t)
      for (const t of taste.winces ?? []) expect(taste.loves, `${id} loves and winces at ${t}`).not.toContain(t)
    }
  })

  it('keep winces rare', () => {
    const wincing = Object.values(TASTES).filter((t) => t.winces?.length)
    expect(wincing.length).toBeLessThanOrEqual(Math.floor(answerIds.length / 4))
  })

  it('make every answer loved by at least one sample building', () => {
    for (const id of answerIds) {
      const lovers = [...all, with_({ neighborhood: 'Pacific Beach' }), with_({ neighborhood: 'Marina' })].filter((b) => feelingAbout(b, id) === 'love')
      expect(lovers.length, id).toBeGreaterThan(0)
    }
  })
})

describe('traits', () => {
  it('come from the building’s height, use and stage', () => {
    expect(hasTrait(with_({ stats: { stories: 2 } }), 'low')).toBe(true)
    expect(hasTrait(with_({ stats: { stories: 8 } }), 'mid')).toBe(true)
    expect(hasTrait(with_({ stats: { stories: 30 } }), 'high')).toBe(true)
    expect(hasTrait(with_({ stats: { stories: 30 } }), 'low')).toBe(false)
    expect(hasTrait(with_({ landUse: 'civic' }), 'civic')).toBe(true)
    expect(hasTrait(with_({ landUse: 'civic' }), 'park')).toBe(false)
    expect(hasTrait(with_({ landUse: 'healthcare' }), 'healthcare')).toBe(true)
    expect(hasTrait(with_({ landUse: 'healthcare' }), 'civic')).toBe(false)
    expect(feelingAbout(with_({ landUse: 'healthcare' }), 'brings-block-together')).toBe('love')
    expect(hasTrait(with_({ status: 'under-construction' }), 'under-construction')).toBe(true)
    expect(hasTrait(with_({ status: 'under-construction' }), 'complete')).toBe(false)
  })

  it('count parking: little of it, or at least a space per home', () => {
    expect(hasTrait(with_({ stats: { stories: 5, homes: 100, parkingSpaces: 40 } }), 'low-parking')).toBe(true)
    expect(hasTrait(with_({ stats: { stories: 5, homes: 100, parkingSpaces: 40 } }), 'lots-of-parking')).toBe(false)
    expect(hasTrait(with_({ stats: { stories: 5, homes: 100, parkingSpaces: 100 } }), 'lots-of-parking')).toBe(true)
    expect(hasTrait(with_({ landUse: 'commercial', stats: { stories: 2, parkingSpaces: 250 } }), 'lots-of-parking')).toBe(true)
    expect(hasTrait(with_({ landUse: 'commercial', stats: { stories: 2, parkingSpaces: 120 } }), 'lots-of-parking')).toBe(false)
    // Unknown parking is neither.
    expect(hasTrait(with_({ stats: { stories: 5, homes: 100 } }), 'lots-of-parking')).toBe(false)
    expect(hasTrait(with_({ stats: { stories: 5, homes: 100 } }), 'low-parking')).toBe(false)
  })

  it('find shops in mixed-use and commercial buildings, or any with commercial space', () => {
    expect(hasTrait(with_({ landUse: 'mixed-use' }), 'shops')).toBe(true)
    expect(hasTrait(with_({ landUse: 'commercial' }), 'shops')).toBe(true)
    expect(hasTrait(with_({ stats: { stories: 5, commercialSqft: 3000 } }), 'shops')).toBe(true)
    expect(hasTrait(base, 'shops')).toBe(false)
  })

  it('count homes ready to move into, history and location', () => {
    expect(hasTrait(with_({ status: 'complete', stats: { stories: 5, homes: 30 } }), 'homes-ready')).toBe(true)
    expect(hasTrait(with_({ status: 'complete', landUse: 'civic' }), 'homes-ready')).toBe(false)
    expect(hasTrait(with_({ status: 'proposed', stats: { stories: 5, homes: 30 } }), 'homes-ready')).toBe(false)
    expect(hasTrait(with_({ stats: { stories: 5, year: 1912 } }), 'historic')).toBe(true)
    expect(hasTrait(with_({ stats: { stories: 5, year: 2024 } }), 'historic')).toBe(false)
    expect(hasTrait(base, 'historic')).toBe(false)
    expect(hasTrait(with_({ neighborhood: COASTAL[0] }), 'coastal')).toBe(true)
    expect(hasTrait(with_({ neighborhood: BAYFRONT[0] }), 'bayfront')).toBe(true)
    // Gaylord Pacific is labelled Chula Vista Bayfront; the rest of Chula Vista is inland.
    expect(hasTrait(with_({ neighborhood: 'Chula Vista Bayfront' }), 'bayfront')).toBe(true)
    expect(hasTrait(with_({ neighborhood: 'Chula Vista' }), 'bayfront')).toBe(false)
    expect(hasTrait(base, 'coastal')).toBe(false)
    expect(hasTrait(base, 'bayfront')).toBe(false)
  })
})

describe('feelings about answers', () => {
  it('love an answer when the building has one of its traits', () => {
    expect(feelingAbout(with_({ status: 'under-construction' }), 'crane-watching')).toBe('love')
    expect(feelingAbout(with_({ status: 'complete' }), 'crane-watching')).toBeNull()
  })

  it('wince when the building has one of its wince traits', () => {
    expect(feelingAbout(with_({ stats: { stories: 2 } }), 'up-high')).toBe('wince')
    expect(feelingAbout(with_({ stats: { stories: 30 } }), 'up-high')).toBe('love')
    expect(feelingAbout(with_({ stats: { stories: 8 } }), 'up-high')).toBeNull()
  })

  it('cancel out when the building has both', () => {
    // Shops (loved) and a space per home (winced) for "a blank wall facing the street".
    const both = with_({ landUse: 'mixed-use', stats: { stories: 6, homes: 100, parkingSpaces: 150 } })
    expect(feelingAbout(both, 'blank-walls')).toBeNull()
  })

  it('know nothing about an answer that doesn’t exist', () => {
    expect(feelingAbout(base, 'not-an-answer')).toBeNull()
  })

  it('list only the answers the building feels something about, in order, and add them up', () => {
    const b = with_({ status: 'under-construction', stats: { stories: 2 } })
    const p = profile([
      ['perfect-sunday', 'crane-watching'],
      ['ideal-neighborhood', 'ocean-breeze'],
      ['looking-for-someone', 'not-afraid-of-height'],
    ])
    expect(answerFeelings(b, p)).toEqual([
      { prompt: 'perfect-sunday', answer: 'crane-watching', feeling: 'love' },
      { prompt: 'looking-for-someone', answer: 'not-afraid-of-height', feeling: 'wince' },
    ])
    expect(chemistry(b, p)).toBe(0)
    expect(chemistry(b, profile([['perfect-sunday', 'crane-watching'], ['love-language', 'affordable']]))).toBe(1)
  })

  it('are nothing without a profile', () => {
    expect(answerFeelings(base, null)).toEqual([])
    expect(chemistry(base, null)).toBe(0)
  })
})
