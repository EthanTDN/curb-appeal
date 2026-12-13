// The player's own dating profile: data format, rules and saving. Pure apart from the
// KeyValue storage the app passes in, so it's all unit tested.
import { AVATARS, type AvatarId } from '../data/avatars'
import { PROFILE_PROMPT_COUNT, findAnswer, findPrompt } from '../data/profilePrompts'
import { LAND_USES, STATUSES, type Building, type LandUse, type Status } from '../data/schema'
import type { KeyValue } from './storage'

export const PROFILE_KEY = 'curb-appeal:profile'
/** When the profile was deleted on this device (an ISO time), so the account can be told. */
export const PROFILE_GONE_KEY = 'curb-appeal:profile-gone'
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
  /** When it was last changed (an ISO time). When two devices disagree, the newer edit wins. */
  updatedAt?: string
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

const isTime = (v: unknown): v is string => typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v))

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
  if (p.updatedAt !== undefined && !isTime(p.updatedAt)) problems.push('updatedAt must be a time')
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

/** Saves the profile and returns it as saved. `at` is when the player made the change. */
export function saveProfile(kv: KeyValue, profile: PlayerProfile, at?: Date): PlayerProfile {
  const problems = profileProblems(profile)
  if (problems.length) throw new Error(`Invalid profile: ${problems.join('; ')}`)
  const saved: PlayerProfile = { ...profile, name: profile.name.trim(), ...(at ? { updatedAt: at.toISOString() } : {}) }
  kv.set(PROFILE_KEY, JSON.stringify(saved))
  kv.remove(PROFILE_GONE_KEY)
  return saved
}

/** Deletes the profile. With `at`, the device remembers when, so a signed-in player's account hears about it. */
export function clearProfile(kv: KeyValue, at?: Date): void {
  const had = kv.get(PROFILE_KEY) !== null
  kv.remove(PROFILE_KEY)
  if (at && had) kv.set(PROFILE_GONE_KEY, at.toISOString())
}

// ---------- Saving the profile to a signed-in player's account ----------

/**
 * What an account keeps of a profile: only what was picked from lists. The name is typed by
 * the player, so it never leaves the device (API.md: nothing typed by players is stored).
 */
export type SyncedProfile = Omit<PlayerProfile, 'name' | 'updatedAt'> & { updatedAt: string }
/** The account's record: a profile, or a note that it was deleted and when. */
export type ProfileRecord = SyncedProfile | { deleted: true; updatedAt: string }

/** A profile saved before profiles had times counts as the oldest edit there is. */
const NEVER = new Date(0).toISOString()

/**
 * Checks a record and rebuilds it from the fields a profile has, so nothing else is kept: not
 * a name, not anything extra. The API passes `now`, and a time later than that is pulled back
 * to it, so a device whose clock is wrong can't win every disagreement from then on.
 */
export function parseProfileRecord(value: unknown, now?: Date): ProfileRecord | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const v = value as Record<string, unknown>
  if (!isTime(v.updatedAt)) return null
  const time = Date.parse(v.updatedAt)
  const updatedAt = new Date(now ? Math.min(time, now.getTime()) : time).toISOString()
  if (v.deleted === true) return { deleted: true, updatedAt }
  if (profileProblems({ ...v, name: '', updatedAt }).length) return null
  const p = v as unknown as PlayerProfile
  return {
    version: 1,
    avatar: p.avatar,
    answers: p.answers.map(({ prompt, answer }) => ({ prompt, answer })),
    lookingFor: { types: [...p.lookingFor.types], heights: [...p.lookingFor.heights], stages: [...p.lookingFor.stages], extras: [...p.lookingFor.extras] },
    updatedAt,
  }
}

/** The newer edit wins. A tie keeps `mine`. */
export function newerRecord(mine: ProfileRecord | null, theirs: ProfileRecord | null): ProfileRecord | null {
  if (!theirs) return mine
  if (!mine) return theirs
  return Date.parse(theirs.updatedAt) > Date.parse(mine.updatedAt) ? theirs : mine
}

/** What this device has to say about the profile: the profile without its name, a deletion, or nothing. */
export function localRecord(kv: KeyValue): ProfileRecord | null {
  const p = loadProfile(kv)
  if (p) return parseProfileRecord({ ...p, updatedAt: p.updatedAt ?? NEVER })
  const gone = kv.get(PROFILE_GONE_KEY)
  return isTime(gone) ? { deleted: true, updatedAt: gone } : null
}

/**
 * Takes in the account's record when it is newer than what's on this device. The name isn't
 * part of the record, so the one on this device stays. Says whether the profile to show changed.
 */
export function applyRecord(kv: KeyValue, theirs: ProfileRecord | null): { changed: false } | { changed: true; profile: PlayerProfile | null } {
  if (!theirs || newerRecord(localRecord(kv), theirs) !== theirs) return { changed: false }
  const mine = loadProfile(kv)
  if ('deleted' in theirs) {
    kv.remove(PROFILE_KEY)
    kv.set(PROFILE_GONE_KEY, theirs.updatedAt)
    return mine ? { changed: true, profile: null } : { changed: false }
  }
  const profile: PlayerProfile = { ...theirs, name: mine?.name ?? '' }
  kv.set(PROFILE_KEY, JSON.stringify(profile))
  kv.remove(PROFILE_GONE_KEY)
  return { changed: true, profile }
}
