// How well a building fits what the player is looking for, and what that does to match chances.
// Pure, so every rule is tested. A profile can only help: a building that isn't your type is never
// less likely to approve you back than with no profile at all.
import type { Building } from '../data/schema'
import { MATCH_CHANCE } from './game'
import { hasExtra, heightOf, type LookingFor, type PlayerProfile } from './profile'

/** At a perfect fit, a building is this much more likely to approve you back (0.25 = 25% more). */
export const FIT_BONUS = 0.25
/** A fit at least this good shows "You're their type". */
export const THEIR_TYPE_FIT = 0.75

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

/** The chance this building approves you back, with your profile's bonus if any. */
export function matchChance(b: Building, profile: PlayerProfile | null): number {
  const base = MATCH_CHANCE[b.rarity]
  return profile ? base * (1 + FIT_BONUS * fitScore(b, profile.lookingFor)) : base
}

export function isTheirType(b: Building, profile: PlayerProfile | null): boolean {
  return !!profile && fitScore(b, profile.lookingFor) >= THEIR_TYPE_FIT
}
