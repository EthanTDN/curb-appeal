// How well a building fits the player's profile, and what that does to match chances. Pure, so
// every rule is tested. Two parts:
// - What you're looking for: a building that is your type is up to 25% more likely to approve you
//   back. One that isn't is never less likely than with no profile.
// - Your answers: each one the building loves adds 10%, each one it winces at takes 10% off
//   (./chemistry.ts). Winces are rare, so a profile helps far more often than it hurts.
import type { Building } from '../data/schema'
import { chemistry } from './chemistry'
import { MATCH_CHANCE } from './game'
import { hasExtra, heightOf, type LookingFor, type PlayerProfile } from './profile'

/** At a perfect fit, a building is this much more likely to approve you back (0.25 = 25% more). */
export const FIT_BONUS = 0.25
/** A fit at least this good shows "You're their type". */
export const THEIR_TYPE_FIT = 0.75
/** Each answer a building loves adds this much to its chance of approving you back; each it winces at takes it off. */
export const ANSWER_STEP = 0.1
/** No building is ever more likely than this to approve you back. */
export const MAX_CHANCE = 0.95

/**
 * 0 to 1: the share of the player's preference groups the building meets. Groups left empty don't
 * count. Extras count by the share of chosen extras the building has. No preferences at all is 0.
 */
export function fitScore(b: Building, lf: LookingFor): number {
  const parts: number[] = []
  if (lf.types.length) parts.push(lf.types.includes(b.landUse) ? 1 : 0)
  if (lf.heights.length) parts.push(lf.heights.includes(heightOf(b.stats.stories)) ? 1 : 0)
  if (lf.stages.length) parts.push(lf.stages.includes(b.status) ? 1 : 0)
  if (lf.extras.length) parts.push(lf.extras.filter((e) => hasExtra(b, e)).length / lf.extras.length)
  return parts.length ? parts.reduce((sum, x) => sum + x, 0) / parts.length : 0
}

/** How much more (or less) likely than usual this building is to approve you back: 0.35 is 35% more. */
export function profileBoost(b: Building, profile: PlayerProfile | null): number {
  if (!profile) return 0
  return FIT_BONUS * fitScore(b, profile.lookingFor) + ANSWER_STEP * chemistry(b, profile)
}

/** The chance this building approves you back, with your profile's effect if any. */
export function matchChance(b: Building, profile: PlayerProfile | null): number {
  const base = MATCH_CHANCE[b.rarity]
  return Math.min(MAX_CHANCE, base * (1 + profileBoost(b, profile)))
}

export function isTheirType(b: Building, profile: PlayerProfile | null): boolean {
  return !!profile && fitScore(b, profile.lookingFor) >= THEIR_TYPE_FIT
}
