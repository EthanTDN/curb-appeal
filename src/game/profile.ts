// The player's own dating profile: data format, rules and saving. Pure apart from the
// KeyValue storage the app passes in, so it's all unit tested.
import { AVATARS, type AvatarId } from '../data/avatars'
import { PROFILE_PROMPT_COUNT, findAnswer, findPrompt } from '../data/profilePrompts'
import { LAND_USES, STATUSES, type Building, type LandUse, type Status } from '../data/schema'
import type { KeyValue } from './storage'

export const PROFILE_KEY = 'curb-appeal:profile'
export const NAME_MAX = 24

export const HEIGHTS = ['low', 'mid', 'high'] as const
export type Height = (typeof HEIGHTS)[number]
export const HEIGHT_LABEL: Record<Height, string> = {
  low: 'Low-rise (1–4 stories)',
  mid: 'Mid-rise (5–11)',
  high: 'High-rise (12+)',
}

export const EXTRAS = ['lots-of-homes', 'affordable-homes', 'low-parking'] as const
export type Extra = (typeof EXTRAS)[number]
export const EXTRA_LABEL: Record<Extra, string> = {
  'lots-of-homes': 'Lots of homes (150+)',
  'affordable-homes': 'Includes affordable homes',
  'low-parking': 'Little or no parking',
}

/** Status labels in dating terms, for "looking for". */
export const STAGE_LABEL: Record<Status, string> = {
  proposed: 'Still a proposal',
  approved: 'Approved',
  'under-construction': 'Under construction',
  complete: 'Move-in ready',
}

const HEIGHT_TAG: Record<Height, string> = { low: 'Low-rise', mid: 'Mid-rise', high: 'High-rise' }
const EXTRA_TAG: Record<Extra, string> = {
  'lots-of-homes': 'Lots of homes',
  'affordable-homes': 'Affordable homes',
  'low-parking': 'Little parking',
}

/** Short tags for what a player is looking for, in a fixed order. Empty means open to anything. */
export function lookingForTags(lf: LookingFor, landUseLabel: Record<LandUse, string>): string[] {
  return [
    ...LAND_USES.filter((t) => lf.types.includes(t)).map((t) => landUseLabel[t]),
    ...HEIGHTS.filter((h) => lf.heights.includes(h)).map((h) => HEIGHT_TAG[h]),
    ...STATUSES.filter((st) => lf.stages.includes(st)).map((st) => STAGE_LABEL[st]),
    ...EXTRAS.filter((e) => lf.extras.includes(e)).map((e) => EXTRA_TAG[e]),
  ]
}

export interface ProfileAnswerChoice {
  prompt: string
  answer: string
}

export interface LookingFor {
  types: LandUse[]
  heights: Height[]
  stages: Status[]
  extras: Extra[]
}

export interface PlayerProfile {
  version: 1
  /** Optional; empty means "Anonymous admirer". */
  name: string
  avatar: AvatarId
  /** Exactly three, each from a different prompt. */
  answers: ProfileAnswerChoice[]
  /** Empty lists mean no preference. */
  lookingFor: LookingFor
}

export const NO_PREFERENCES: LookingFor = { types: [], heights: [], stages: [], extras: [] }

export function displayName(p: Pick<PlayerProfile, 'name'>): string {
  return p.name.trim() || 'Anonymous admirer'
}

export function heightOf(stories: number): Height {
  return stories <= 4 ? 'low' : stories <= 11 ? 'mid' : 'high'
}

/** Whether a building has a "looking for" extra. Unknown stats count as no. */
export function hasExtra(b: Building, extra: Extra): boolean {
  const { homes, affordableHomes, parkingSpaces } = b.stats
  switch (extra) {
    case 'lots-of-homes':
      return (homes ?? 0) >= 150
    case 'affordable-homes':
      return (affordableHomes ?? 0) > 0
    case 'low-parking':
      return parkingSpaces !== undefined && (homes ? parkingSpaces <= homes / 2 : parkingSpaces === 0)
  }
}

const isSubset = <T extends string>(v: unknown, allowed: readonly T[]) =>
  Array.isArray(v) && v.every((x) => allowed.includes(x)) && new Set(v).size === v.length

/** Returns a list of problems; empty means the profile is valid. */
export function profileProblems(x: unknown): string[] {
  const p = x as Partial<PlayerProfile> | null
  if (!p || typeof p !== 'object') return ['not a profile']
  const problems: string[] = []
  if (p.version !== 1) problems.push('version must be 1')
  if (typeof p.name !== 'string') problems.push('name must be text')
  else if (p.name.trim().length > NAME_MAX) problems.push(`name must be at most ${NAME_MAX} characters`)
  else if (/[\u0000-\u001f\u007f]/.test(p.name)) problems.push('name has control characters')
  if (!AVATARS.some((a) => a.id === p.avatar)) problems.push('unknown avatar')
  if (!Array.isArray(p.answers) || p.answers.length !== PROFILE_PROMPT_COUNT) {
    problems.push(`needs exactly ${PROFILE_PROMPT_COUNT} answers`)
  } else {
    if (new Set(p.answers.map((a) => a?.prompt)).size !== p.answers.length) problems.push('each answer needs a different prompt')
    for (const a of p.answers) {
      if (!a || !findPrompt(a.prompt)) problems.push(`unknown prompt ${a?.prompt}`)
      else if (!findAnswer(a.prompt, a.answer)) problems.push(`unknown answer ${a.answer} for ${a.prompt}`)
    }
  }
  const lf = p.lookingFor as Partial<LookingFor> | undefined
  if (!lf || typeof lf !== 'object') problems.push('lookingFor is required')
  else {
    if (!isSubset(lf.types, LAND_USES)) problems.push('lookingFor.types has unknown or repeated values')
    if (!isSubset(lf.heights, HEIGHTS)) problems.push('lookingFor.heights has unknown or repeated values')
    if (!isSubset(lf.stages, STATUSES)) problems.push('lookingFor.stages has unknown or repeated values')
    if (!isSubset(lf.extras, EXTRAS)) problems.push('lookingFor.extras has unknown or repeated values')
  }
  return problems
}

/** Saved profile, or null if there's none or it's damaged. */
export function loadProfile(kv: KeyValue): PlayerProfile | null {
  try {
    const parsed: unknown = JSON.parse(kv.get(PROFILE_KEY) ?? 'null')
    if (parsed !== null && profileProblems(parsed).length === 0) return parsed as PlayerProfile
  } catch {
    // damaged save: act as if there's no profile
  }
  return null
}

export function saveProfile(kv: KeyValue, profile: PlayerProfile): void {
  const problems = profileProblems(profile)
  if (problems.length) throw new Error(`Invalid profile: ${problems.join('; ')}`)
  kv.set(PROFILE_KEY, JSON.stringify({ ...profile, name: profile.name.trim() }))
}

export function clearProfile(kv: KeyValue): void {
  kv.remove(PROFILE_KEY)
}
