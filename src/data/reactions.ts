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
  '{building} went weak in the knees at your answer about {topic}.',
  '{building} told its friends about your answer about {topic}.',
  '{building} felt a real connection in your answer about {topic}.',
  '{building} is still smiling about your answer about {topic}.',
]

/**
 * Lines for particular answers, keyed by answer id, in the order of profilePrompts.ts. An answer
 * without one uses a template above. Each line is said by buildings that love the answer and by
 * ones that don't mind it, so it must suit both (never one that winces: src/game/reaction.ts).
 */
export const ANSWER_LINES: Record<string, string> = {
  // My ideal neighborhood…
  'walk-everywhere': '{building} wants to be on your walk to tacos.',
  'jacaranda-streets': '{building} goes a little purple when you mention jacarandas.',
  'trolley-line': '{building} heard a trolley bell and thought of you.',
  'where-the-cranes-are': '{building} has a soft spot for crane chasers.',
  'ocean-breeze': '{building} admires your commitment to sea air.',
  'up-high': '{building} has always had a thing for people who aim high.',
  // Dealbreaker…
  'blank-walls': '{building} agrees: blank walls are a dealbreaker.',
  'parking-podium': '{building} agrees: a podium is a lot for a first date.',
  'no-retail': '{building} believes every sidewalk deserves a shop window.',
  'all-beige': '{building} has never felt so seen about beige.',
  'slow-approvals': '{building} has opinions about approval timelines too.',
  'no-bike-parking': '{building} thinks your bike deserves a good home too.',
  // My love language…
  retail: '{building} blushed at your answer about ground-floor retail.',
  'bike-lanes': '{building} thinks protected bike lanes are deeply romantic.',
  affordable: '{building} loves that you care about rent, not just looks.',
  'good-lobby': '{building} thinks a good lobby says a lot about someone.',
  setbacks: '{building} finds a tasteful setback very attractive too.',
  // Looking for someone who…
  'strong-foundation': '{building} wants something built to last, too.',
  'not-afraid-of-height': '{building} gets a little dizzy around you, in a good way.',
  'brings-block-together': '{building} thinks you’d be the life of the block party.',
  'good-bones': '{building} is flattered you look at the bones first.',
  'public-comment': '{building} admires anyone who survives public comment.',
  'mixes-it-up': '{building} believes in homes upstairs and coffee downstairs.',
  // My perfect Sunday…
  'farmers-market': '{building} would carry your tote bag all the way home.',
  'crane-watching': '{building} has a soft spot for crane watchers.',
  'council-minutes': '{building} also reads council minutes for fun. Swoon.',
  'beach-burrito-nap': '{building} approves of your beach, burrito, nap plan.',
  'open-houses': '{building} would love to give you the tour.',
  'bayfront-ride': '{building} wants to hear about every mile of your ride.',
  // The way to my heart…
  'big-windows': '{building} lights up a little whenever you’re around.',
  murals: '{building} thinks a good mural is basically a love letter.',
  'historic-details': '{building} adores someone who notices the little details.',
  'solar-roof': '{building} is soaking up your sunny outlook.',
  'pet-friendly': '{building} would very much like to meet your dog.',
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
