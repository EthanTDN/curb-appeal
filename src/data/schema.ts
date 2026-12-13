// The shape of one building profile, and a validator for buildings.json.

export const LAND_USES = ['residential', 'mixed-use', 'commercial', 'civic', 'healthcare', 'park'] as const
export const STATUSES = ['proposed', 'approved', 'under-construction', 'complete'] as const
export const RARITIES = ['common', 'uncommon', 'rare', 'landmark'] as const

export type LandUse = (typeof LAND_USES)[number]
export type Status = (typeof STATUSES)[number]
export type Rarity = (typeof RARITIES)[number]

export interface Photo {
  src: string
  alt: string
  /** Who took it / who owns it. Required: only use photos we have the rights to. */
  credit: string
}

export interface Prompt {
  question: string
  answer: string
}

export interface BuildingStats {
  stories: number
  heightFt?: number
  homes?: number
  affordableHomes?: number
  commercialSqft?: number
  parkingSpaces?: number
  year?: number
}

export interface Building {
  id: string
  name: string
  neighborhood: string
  address: string
  landUse: LandUse
  status: Status
  stats: BuildingStats
  /** Left out when the article doesn't name one. */
  architect?: string
  developer?: string
  /** Empty means the app draws a facade illustration instead. */
  photos: Photo[]
  articleUrl: string
  bio: string
  prompts: Prompt[]
  rarity: Rarity
  /** True for made-up sample buildings. */
  placeholder?: boolean
}

export const STATUS_LABEL: Record<Status, string> = {
  proposed: 'Proposed',
  approved: 'Approved',
  'under-construction': 'Under construction',
  complete: 'Complete',
}

export const LAND_USE_LABEL: Record<LandUse, string> = {
  residential: 'Residential',
  'mixed-use': 'Mixed-use',
  commercial: 'Commercial',
  civic: 'Civic',
  healthcare: 'Healthcare',
  park: 'Park',
}

export const RARITY_LABEL: Record<Rarity, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  landmark: 'Landmark',
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isCount = (v: unknown) => v === undefined || (typeof v === 'number' && Number.isInteger(v) && v >= 0)

/** Returns a list of problems with one building; empty means it's valid. */
export function validateBuilding(b: unknown): string[] {
  const errors: string[] = []
  if (typeof b !== 'object' || b === null) return ['not an object']
  const x = b as Record<string, unknown>
  const label = isText(x.id) ? x.id : '(no id)'
  const need = (cond: boolean, msg: string) => {
    if (!cond) errors.push(`${label}: ${msg}`)
  }

  need(isText(x.id) && /^[a-z0-9-]+$/.test(x.id as string), 'id must be lowercase letters, digits and dashes')
  for (const f of ['name', 'neighborhood', 'address', 'bio'] as const) need(isText(x[f]), `${f} is required`)
  for (const f of ['architect', 'developer'] as const) need(x[f] === undefined || isText(x[f]), `${f} must be text if given`)
  need(LAND_USES.includes(x.landUse as LandUse), `landUse must be one of ${LAND_USES.join(', ')}`)
  need(STATUSES.includes(x.status as Status), `status must be one of ${STATUSES.join(', ')}`)
  need(RARITIES.includes(x.rarity as Rarity), `rarity must be one of ${RARITIES.join(', ')}`)
  need(isText(x.articleUrl) && /^https?:\/\//.test(x.articleUrl as string), 'articleUrl must be a web address')
  need(typeof x.bio !== 'string' || x.bio.length <= 280, 'bio must be 280 characters or fewer')

  const s = x.stats as Record<string, unknown> | undefined
  if (typeof s !== 'object' || s === null) {
    errors.push(`${label}: stats are required`)
  } else {
    need(typeof s.stories === 'number' && Number.isInteger(s.stories) && s.stories >= 1, 'stats.stories must be a whole number, at least 1')
    for (const f of ['heightFt', 'homes', 'affordableHomes', 'commercialSqft', 'parkingSpaces', 'year']) {
      need(isCount(s[f]), `stats.${f} must be a whole number if given`)
    }
    need(
      typeof s.affordableHomes !== 'number' || typeof s.homes !== 'number' || s.affordableHomes <= s.homes,
      'stats.affordableHomes cannot exceed stats.homes',
    )
  }

  if (!Array.isArray(x.photos)) errors.push(`${label}: photos must be a list (it can be empty)`)
  else x.photos.forEach((p: Record<string, unknown>, i: number) => {
    need(isText(p?.src) && isText(p?.alt) && isText(p?.credit), `photos[${i}] needs src, alt and credit`)
  })

  if (!Array.isArray(x.prompts) || x.prompts.length < 2) errors.push(`${label}: at least 2 prompts are required`)
  else x.prompts.forEach((p: Record<string, unknown>, i: number) => {
    need(isText(p?.question) && isText(p?.answer), `prompts[${i}] needs a question and an answer`)
  })

  return errors
}

/** Validates a whole list, including that ids are unique. */
export function validateBuildings(list: unknown): string[] {
  if (!Array.isArray(list)) return ['buildings must be a list']
  const errors = list.flatMap(validateBuilding)
  const seen = new Set<string>()
  for (const b of list as Building[]) {
    if (seen.has(b.id)) errors.push(`${b.id}: duplicate id`)
    seen.add(b.id)
  }
  return errors
}
