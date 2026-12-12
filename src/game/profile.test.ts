import { describe, expect, it } from 'vitest'
import raw from '../data/buildings.json'
import { AVATARS } from '../data/avatars'
import { PROFILE_PROMPTS } from '../data/profilePrompts'
import type { Building } from '../data/schema'
import { memoryStorage } from './storage'
import {
  NO_PREFERENCES, PROFILE_GONE_KEY, PROFILE_KEY, applyRecord, clearProfile, displayName, hasExtra, heightOf, loadProfile, localRecord, newerRecord,
  parseProfileRecord, profileProblems, saveProfile,
  type PlayerProfile, type ProfileRecord,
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

describe("saving the profile to a signed-in player's account", () => {
  const EARLY = '2026-12-10T08:00:00.000Z'
  const LATE = '2026-12-12T08:00:00.000Z'
  const { name: _name, ...picks } = valid()
  const record = (updatedAt: string, extra: Partial<PlayerProfile> = {}): ProfileRecord => ({ ...picks, ...extra, updatedAt })
  const gone = (updatedAt: string): ProfileRecord => ({ deleted: true, updatedAt })

  it('stamps each save with its time, and remembers when a profile was deleted', () => {
    const kv = memoryStorage()
    expect(saveProfile(kv, valid(), new Date(EARLY))).toEqual({ ...valid(), updatedAt: EARLY })
    expect(loadProfile(kv)?.updatedAt).toBe(EARLY)
    clearProfile(kv, new Date(LATE))
    expect(loadProfile(kv)).toBeNull()
    expect(kv.get(PROFILE_GONE_KEY)).toBe(LATE)
    // Making a new one forgets the deletion.
    saveProfile(kv, valid(), new Date(LATE))
    expect(kv.get(PROFILE_GONE_KEY)).toBeNull()
    // Deleting nothing leaves no note.
    const empty = memoryStorage()
    clearProfile(empty, new Date(LATE))
    expect(empty.get(PROFILE_GONE_KEY)).toBeNull()
  })

  it('refuses a time that is not a time', () => {
    expect(profileProblems({ ...valid(), updatedAt: 'yesterday-ish' })).toEqual(['updatedAt must be a time'])
    expect(profileProblems({ ...valid(), updatedAt: 5 })).toEqual(['updatedAt must be a time'])
    expect(profileProblems({ ...valid(), updatedAt: EARLY })).toEqual([])
  })

  describe('parseProfileRecord', () => {
    it('keeps only what was picked from lists: no name, nothing extra', () => {
      const sent = { ...valid(), updatedAt: EARLY, name: 'Swipe Fan', email: 'sam@example.com', lookingFor: { ...valid().lookingFor, note: 'call me' }, answers: valid().answers.map((a) => ({ ...a, comment: 'hi' })) }
      const kept = parseProfileRecord(sent)
      expect(kept).toEqual(record(EARLY))
      expect(JSON.stringify(kept)).not.toMatch(/Swipe Fan|sam@example|call me|comment/)
    })

    it('reads a deletion', () => {
      expect(parseProfileRecord({ deleted: true, updatedAt: EARLY, name: 'x' })).toEqual(gone(EARLY))
    })

    it('refuses what is not a profile', () => {
      for (const bad of [null, 'profile', [], {}, { ...picks }, { ...picks, updatedAt: 'soon' }, { ...picks, updatedAt: EARLY, avatar: 'dragon' }, { ...picks, updatedAt: EARLY, answers: [] }, { deleted: 'yes', updatedAt: EARLY }]) {
        expect(parseProfileRecord(bad)).toBeNull()
      }
    })

    it('pulls a time in the future back to now when told what now is', () => {
      const now = new Date('2026-12-11T00:00:00.000Z')
      expect(parseProfileRecord(record(LATE), now)?.updatedAt).toBe(now.toISOString())
      expect(parseProfileRecord(record(EARLY), now)?.updatedAt).toBe(EARLY)
      expect(parseProfileRecord(gone('2030-01-01T00:00:00Z'), now)).toEqual(gone(now.toISOString()))
      // The app trusts the account's time as it is.
      expect(parseProfileRecord(record(LATE))?.updatedAt).toBe(LATE)
    })

    it('writes every time the same way, so times compare as text too', () => {
      expect(parseProfileRecord(record('2026-12-10T00:00:00-08:00'))?.updatedAt).toBe('2026-12-10T08:00:00.000Z')
    })
  })

  it('the newer edit wins, and a tie keeps mine', () => {
    const mine = record(EARLY)
    const theirs = record(LATE, { avatar: 'sun' })
    expect(newerRecord(mine, theirs)).toBe(theirs)
    expect(newerRecord(theirs, mine)).toBe(theirs)
    expect(newerRecord(mine, record(EARLY, { avatar: 'sun' }))).toBe(mine)
    expect(newerRecord(mine, gone(LATE))).toEqual(gone(LATE))
    expect(newerRecord(gone(LATE), mine)).toEqual(gone(LATE))
    expect(newerRecord(null, theirs)).toBe(theirs)
    expect(newerRecord(mine, null)).toBe(mine)
    expect(newerRecord(null, null)).toBeNull()
  })

  it("says what this device knows: the profile without its name, a deletion, or nothing", () => {
    const kv = memoryStorage()
    expect(localRecord(kv)).toBeNull()
    saveProfile(kv, valid(), new Date(EARLY))
    expect(localRecord(kv)).toEqual(record(EARLY))
    expect(JSON.stringify(localRecord(kv))).not.toContain('Swipe Fan')
    clearProfile(kv, new Date(LATE))
    expect(localRecord(kv)).toEqual(gone(LATE))
    // A profile saved before profiles had times counts as the oldest edit there is.
    const old = memoryStorage({ [PROFILE_KEY]: JSON.stringify(valid()) })
    expect(localRecord(old)).toEqual(record('1970-01-01T00:00:00.000Z'))
  })

  describe('applyRecord', () => {
    it("takes a newer profile from the account and keeps this device's name", () => {
      const kv = memoryStorage()
      saveProfile(kv, valid(), new Date(EARLY))
      expect(applyRecord(kv, record(LATE, { avatar: 'sun' }))).toEqual({ changed: true, profile: { ...valid(), avatar: 'sun', updatedAt: LATE } })
      expect(loadProfile(kv)).toEqual({ ...valid(), avatar: 'sun', updatedAt: LATE })
    })

    it('leaves the device alone when the account is older, the same, or has nothing', () => {
      const kv = memoryStorage()
      saveProfile(kv, valid(), new Date(LATE))
      for (const theirs of [record(EARLY, { avatar: 'sun' }), record(LATE, { avatar: 'sun' }), gone(EARLY), null]) {
        expect(applyRecord(kv, theirs)).toEqual({ changed: false })
      }
      expect(loadProfile(kv)).toEqual({ ...valid(), updatedAt: LATE })
    })

    it('brings a profile to a device that has none, without a name', () => {
      const kv = memoryStorage()
      expect(applyRecord(kv, record(EARLY))).toEqual({ changed: true, profile: { ...valid(), name: '', updatedAt: EARLY } })
      expect(displayName(loadProfile(kv)!)).toBe('Anonymous admirer')
    })

    it('deletes the profile when it was deleted on another device since', () => {
      const kv = memoryStorage()
      saveProfile(kv, valid(), new Date(EARLY))
      expect(applyRecord(kv, gone(LATE))).toEqual({ changed: true, profile: null })
      expect(loadProfile(kv)).toBeNull()
      expect(localRecord(kv)).toEqual(gone(LATE))
      // A device with no profile has nothing to change.
      expect(applyRecord(memoryStorage(), gone(LATE))).toEqual({ changed: false })
    })

    it('a profile made after a deletion comes back', () => {
      const kv = memoryStorage()
      saveProfile(kv, valid(), new Date(EARLY))
      clearProfile(kv, new Date('2026-12-11T08:00:00.000Z'))
      expect(applyRecord(kv, record(LATE)).changed).toBe(true)
      expect(kv.get(PROFILE_GONE_KEY)).toBeNull()
    })
  })
})

