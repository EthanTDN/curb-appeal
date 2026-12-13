// How a building feels about the player's profile answers, worked out from its data. Pure, so every
// rule is tested. What each answer does is in src/data/tastes.ts; what it does to match chances is
// in ./fit.ts.
// Kept free of the prompts' text (src/data/profilePrompts.ts), which the screens look up from the
// ids, so the game's main script doesn't carry it.
import { TASTES } from '../data/tastes'
import type { Building } from '../data/schema'
import { hasExtra, heightOf, type PlayerProfile } from './profile'

/** Things a building can be, each worked out from its data in `hasTrait`. */
export const TRAITS = [
  'low', 'mid', 'high',
  'residential', 'mixed-use', 'commercial', 'civic', 'healthcare', 'park',
  'proposed', 'approved', 'under-construction', 'complete',
  'lots-of-homes', 'affordable-homes', 'low-parking', 'lots-of-parking',
  'shops', 'homes-ready', 'historic', 'coastal', 'bayfront',
] as const
export type Trait = (typeof TRAITS)[number]

/** Neighborhoods on the ocean. Only these count as coastal. */
export const COASTAL = ['Pacific Beach', 'Mission Beach', 'Ocean Beach', 'La Jolla', 'Imperial Beach', 'Mission Bay', 'Point Loma', 'Coronado', 'Del Mar', 'Solana Beach', 'Encinitas', 'Carlsbad', 'Oceanside']
/** Neighborhoods on San Diego Bay. Only these count as bayfront. */
export const BAYFRONT = ['Marina', 'Harbor Island', 'Shelter Island', 'Little Italy', 'Columbia', 'Columbia Core', 'Downtown-Columbia', 'Barrio Logan', 'Point Loma', 'Coronado', 'Embarcadero', 'Airport', 'Chula Vista Bayfront']
/** Built before this year counts as historic. */
export const HISTORIC_BEFORE = 1950

export function hasTrait(b: Building, t: Trait): boolean {
  const { homes, parkingSpaces, commercialSqft, year } = b.stats
  switch (t) {
    case 'low':
    case 'mid':
    case 'high':
      return heightOf(b.stats.stories) === t
    case 'residential':
    case 'mixed-use':
    case 'commercial':
    case 'civic':
    case 'healthcare':
    case 'park':
      return b.landUse === t
    case 'proposed':
    case 'approved':
    case 'under-construction':
    case 'complete':
      return b.status === t
    case 'lots-of-homes':
    case 'affordable-homes':
    case 'low-parking':
      return hasExtra(b, t)
    case 'lots-of-parking':
      // At least one space per home, or a big lot or garage for a building without homes.
      return parkingSpaces !== undefined && (homes ? parkingSpaces >= homes : parkingSpaces >= 200)
    case 'shops':
      return b.landUse === 'commercial' || b.landUse === 'mixed-use' || (commercialSqft ?? 0) > 0
    case 'homes-ready':
      return b.status === 'complete' && (homes ?? 0) > 0
    case 'historic':
      return year !== undefined && year < HISTORIC_BEFORE
    case 'coastal':
      return COASTAL.includes(b.neighborhood)
    case 'bayfront':
      return BAYFRONT.includes(b.neighborhood)
  }
}

export type Feeling = 'love' | 'wince'

/** How the building feels about one answer, or null if it doesn't mind either way. */
export function feelingAbout(b: Building, answerId: string): Feeling | null {
  const taste = TASTES[answerId]
  if (!taste) return null
  const loves = taste.loves.some((t) => hasTrait(b, t))
  const winces = (taste.winces ?? []).some((t) => hasTrait(b, t))
  return loves === winces ? null : loves ? 'love' : 'wince'
}

export interface AnswerFeeling {
  /** The prompt and answer ids, as on the profile; findAnswer (src/data/profilePrompts.ts) gives the words. */
  prompt: string
  answer: string
  feeling: Feeling
}

/** The player's answers the building feels something about, in the profile's order. */
export function answerFeelings(b: Building, profile: PlayerProfile | null): AnswerFeeling[] {
  const out: AnswerFeeling[] = []
  for (const a of profile?.answers ?? []) {
    const feeling = feelingAbout(b, a.answer)
    if (feeling) out.push({ prompt: a.prompt, answer: a.answer, feeling })
  }
  return out
}

/** Answers loved minus answers winced at: from -3 to 3 with three answers. */
export function chemistry(b: Building, profile: PlayerProfile | null): number {
  return answerFeelings(b, profile).reduce((sum, f) => sum + (f.feeling === 'love' ? 1 : -1), 0)
}
