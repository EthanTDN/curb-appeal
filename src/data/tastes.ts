// How buildings feel about each answer on the player's dating profile (src/data/profilePrompts.ts).
// A building loves an answer if it has one of the answer's `loves` traits, and winces at it if it
// has one of its `winces` traits (both at once cancel out). Each answer a building loves makes it a
// little more likely to approve you back; each one it winces at, a little less (src/game/chemistry.ts).
//
// Rules (CONTENT-GUIDE.md, "Profile answers and chemistry"):
// - Traits come only from the building's data (src/game/chemistry.ts says how each is worked out),
//   so a building's taste never rests on a made-up fact.
// - It's about the building's feelings: a tall tower loves your answer about setbacks because towers
//   care about setbacks, not because it claims to have one.
// - Winces are rare and only where the answer is about something the building plainly is (you said
//   parking podiums are a dealbreaker, and it has a lot of parking). Most answers only ever help.
// - Every answer has at least one `loves` trait, so every pick counts for some buildings.
import type { Trait } from '../game/chemistry'

export interface Taste {
  loves: Trait[]
  winces?: Trait[]
}

/** By answer id. src/game/chemistry.test.ts checks every answer in profilePrompts.ts has one. */
export const TASTES: Record<string, Taste> = {
  // My ideal neighborhood…
  'walk-everywhere': { loves: ['shops', 'low-parking'] },
  'jacaranda-streets': { loves: ['low'], winces: ['high'] },
  'trolley-line': { loves: ['low-parking', 'lots-of-homes'] },
  'where-the-cranes-are': { loves: ['under-construction'] },
  'ocean-breeze': { loves: ['coastal'] },
  'up-high': { loves: ['high'], winces: ['low'] },

  // Dealbreaker…
  'blank-walls': { loves: ['shops'], winces: ['lots-of-parking'] },
  'parking-podium': { loves: ['low-parking'], winces: ['lots-of-parking'] },
  'no-retail': { loves: ['shops'] },
  // A building that's still a picture can be any colour it likes.
  'all-beige': { loves: ['proposed', 'approved'] },
  'slow-approvals': { loves: ['under-construction', 'complete'], winces: ['proposed'] },
  'no-bike-parking': { loves: ['low-parking'] },

  // My love language…
  retail: { loves: ['shops'] },
  'bike-lanes': { loves: ['low-parking'] },
  'rooftop-decks': { loves: ['mid', 'high'] },
  affordable: { loves: ['affordable-homes'] },
  'good-lobby': { loves: ['high'] },
  setbacks: { loves: ['high'] },

  // Looking for someone who…
  'strong-foundation': { loves: ['under-construction', 'complete'] },
  'not-afraid-of-height': { loves: ['high'], winces: ['low'] },
  'brings-block-together': { loves: ['mixed-use', 'civic', 'park'] },
  'good-bones': { loves: ['complete', 'historic'] },
  'public-comment': { loves: ['proposed', 'approved'] },
  'mixes-it-up': { loves: ['mixed-use'] },

  // My perfect Sunday…
  'farmers-market': { loves: ['shops', 'park'] },
  'crane-watching': { loves: ['under-construction'] },
  'council-minutes': { loves: ['proposed', 'civic'] },
  'beach-burrito-nap': { loves: ['coastal'] },
  'open-houses': { loves: ['homes-ready'] },
  'bayfront-ride': { loves: ['bayfront'] },

  // The way to my heart…
  'big-windows': { loves: ['mid', 'high'] },
  murals: { loves: ['low', 'civic'] },
  courtyard: { loves: ['mid', 'lots-of-homes'] },
  'historic-details': { loves: ['historic'] },
  'solar-roof': { loves: ['proposed', 'approved', 'under-construction'] },
  'pet-friendly': { loves: ['residential', 'park'] },
}
