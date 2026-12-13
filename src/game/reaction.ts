// Picks the line a matched building says about the player's profile. Pure and stable: the same
// building and profile always give the same line.
// It never says it liked an answer it winces at (./chemistry.ts), and when it loves any of the
// player's answers it talks about one of those, so the match screen agrees with its full profile.
import { findAnswer } from '../data/profilePrompts'
import { ANSWER_LINES, ANSWER_TEMPLATES, EXTRA_LINES, HEIGHT_LINES, STAGE_LINES, TYPE_LINE } from '../data/reactions'
import { LAND_USE_LABEL, type Building } from '../data/schema'
import { feelingAbout } from './chemistry'
import { hasExtra, heightOf, type PlayerProfile, type ProfileAnswerChoice } from './profile'
import { hashString } from './random'

/** The building's line about one answer, before filling in its name. */
function answerLine(a: ProfileAnswerChoice): string | null {
  const own = ANSWER_LINES[a.answer]
  if (own) return own
  const topic = findAnswer(a.prompt, a.answer)?.topic
  return topic ? ANSWER_TEMPLATES[hashString(a.answer) % ANSWER_TEMPLATES.length].replace('{topic}', topic) : null
}

const lines = (answers: ProfileAnswerChoice[]) => answers.map(answerLine).filter((l): l is string => l !== null)

/**
 * Every line this building could say about this profile, before filling in its name: lines about
 * the answers it loves if there are any, otherwise lines about what you're looking for that it
 * really is, and about the answers it doesn't mind. Never a line about an answer it winces at.
 */
export function reactionCandidates(b: Building, profile: PlayerProfile): string[] {
  const loved = profile.answers.filter((a) => feelingAbout(b, a.answer) === 'love')
  if (loved.length) return lines(loved)

  const lf = profile.lookingFor
  const out: string[] = []
  if (lf.types.includes(b.landUse)) out.push(TYPE_LINE.replace('{type}', LAND_USE_LABEL[b.landUse].toLowerCase()))
  const h = heightOf(b.stats.stories)
  if (lf.heights.includes(h)) out.push(HEIGHT_LINES[h])
  if (lf.stages.includes(b.status)) out.push(STAGE_LINES[b.status])
  for (const e of lf.extras) if (hasExtra(b, e)) out.push(EXTRA_LINES[e])
  out.push(...lines(profile.answers.filter((a) => feelingAbout(b, a.answer) === null)))
  return out
}

/** The building's line about your profile, or null without a profile (or with nothing nice to say). */
export function reactionLine(b: Building, profile: PlayerProfile | null): string | null {
  if (!profile) return null
  const candidates = reactionCandidates(b, profile)
  if (!candidates.length) return null
  const key = `${b.id}|${JSON.stringify(profile.answers)}|${JSON.stringify(profile.lookingFor)}`
  return candidates[hashString(key) % candidates.length].replace('{building}', b.name)
}
