// Lines a building says about the player's profile on the match screen. {building} is replaced
// with the building's name. Rules (see CONTENT-GUIDE.md, "Reaction lines"):
// - Lines are about the building's feelings. They never state a fact about a building, except the
//   trait lines below, which are only used when the building's data really has that trait.
// - Affectionate, never about real people or businesses. At most about 90 characters.
// - A building never says one about an answer it winces at, and when it loves any of the player's
//   answers it talks about one of those (src/data/tastes.ts, src/game/reaction.ts).
import type { Height, Extra } from '../game/profile'
import type { Status } from './schema'

/** Used for any answer without a line of its own. {topic} comes from profilePrompts.ts. */
export const ANSWER_TEMPLATES = [
  '{building} liked your answer about {topic}.',
  '{building} can’t stop thinking about your answer about {topic}.',
  '{building} saved your answer about {topic} to read again later.',
]

/** Lines for particular answers, keyed by answer id. */
export const ANSWER_LINES: Record<string, string> = {
  'trolley-line': '{building} heard a trolley bell and thought of you.',
  'where-the-cranes-are': '{building} has a soft spot for crane chasers.',
  'blank-walls': '{building} agrees: blank walls are a dealbreaker.',
  'all-beige': '{building} has never felt so seen about beige.',
  'slow-approvals': '{building} has opinions about approval timelines too.',
  retail: '{building} blushed at your answer about ground-floor retail.',
  'good-lobby': '{building} thinks a good lobby says a lot about someone.',
  setbacks: '{building} finds a tasteful setback very attractive too.',
  'public-comment': '{building} admires anyone who survives public comment.',
  'council-minutes': '{building} also reads council minutes for fun. Swoon.',
  'crane-watching': '{building} has a soft spot for crane watchers.',
  'beach-burrito-nap': '{building} approves of your beach, burrito, nap plan.',
  'open-houses': '{building} would love to give you the tour.',
}

/** Trait lines: only used when the building has the trait the player is looking for. */
export const TYPE_LINE = '{building} noticed you’re into {type} buildings.'

export const HEIGHT_LINES: Record<Height, string> = {
  low: '{building} likes that you keep things low-key.',
  mid: '{building} thinks mid-rise is the sweet spot too.',
  high: '{building} likes that you aren’t afraid of a little height.',
}

export const STAGE_LINES: Record<Status, string> = {
  proposed: '{building} is still just a proposal, and loves that you see its potential.',
  approved: '{building} just got approved and wanted you to be the first to know.',
  'under-construction': '{building} says pardon the scaffolding, it’s a work in progress.',
  complete: '{building} is move-in ready, and thinks you might be too.',
}

export const EXTRA_LINES: Record<Extra, string> = {
  'lots-of-homes': '{building} has room for a lot of neighbors, and you noticed.',
  'affordable-homes': '{building} is proud of its affordable homes. Thanks for asking.',
  'low-parking': '{building} is thrilled you don’t care about parking.',
}
