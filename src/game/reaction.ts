// Picks the line a matched building says about the player's profile. Pure and stable: the same
// building and profile always give the same line.
import { findAnswer } from '../data/profilePrompts'
import { ANSWER_LINES, ANSWER_TEMPLATES, EXTRA_LINES, HEIGHT_LINES, STAGE_LINES, TYPE_LINE } from '../data/reactions'
import { LAND_USE_LABEL, type Building } from '../data/schema'
import { hasExtra, heightOf, type PlayerProfile } from './profile'
import { hashString } from './random'

/** Every line this building could say about this profile, before filling in its name. */
export function reactionCandidates(b: Building, profile: PlayerProfile): string[] {
  const lf = profile.lookingFor
  const lines: string[] = []
  if (lf.types.includes(b.landUse)) lines.push(TYPE_LINE.replace('{type}', LAND_USE_LABEL[b.landUse].toLowerCase()))
  const h = heightOf(b.stats.stories)
  if (lf.heights.includes(h)) lines.push(HEIGHT_LINES[h])
  if (lf.stages.includes(b.status)) lines.push(STAGE_LINES[b.status])
  for (const e of lf.extras) if (hasExtra(b, e)) lines.push(EXTRA_LINES[e])
  for (const a of profile.answers) {
    const own = ANSWER_LINES[a.answer]
    const topic = findAnswer(a.prompt, a.answer)?.topic
    if (own) lines.push(own)
    else if (topic) lines.push(ANSWER_TEMPLATES[hashString(a.answer) % ANSWER_TEMPLATES.length].replace('{topic}', topic))
  }
  return lines
}

/** The building's line about your profile, or null without a profile. */
export function reactionLine(b: Building, profile: PlayerProfile | null): string | null {
  if (!profile) return null
  const lines = reactionCandidates(b, profile)
  if (!lines.length) return null
  const key = `${b.id}|${JSON.stringify(profile.answers)}|${JSON.stringify(profile.lookingFor)}`
  return lines[hashString(key) % lines.length].replace('{building}', b.name)
}
