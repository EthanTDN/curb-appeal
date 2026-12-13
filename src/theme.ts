// Curb Appeal wears BuildSD's colours and typefaces (buildsd.org): cream paper, black ink,
// BuildSD green, Orelega One for display and Barlow for text.
//
// This file is for code that can't read CSS variables: the building drawings, the avatars
// and the share images. src/styles.css declares the same values as custom properties, and
// theme.test.ts fails if the two drift apart.
export const COLOR = {
  /** Page background (BuildSD's background cream). */
  paper: '#F2E4CB',
  /** Cards and sheets, a step lighter than the page. */
  card: '#FCF6E8',
  /** Muted fills and insets (BuildSD's surface tan). */
  tan: '#E8D7B9',
  /** Hairlines on cards. */
  line: '#D6C4A1',
  /** Text fields and answer boxes. */
  white: '#FFFDF8',
  ink: '#000000',
  /** Secondary text; readable on paper, card and tan. */
  inkSoft: '#574F42',
  /** BuildSD's green, for fills and large decoration. */
  green: '#009900',
  /** A deeper green that small text and buttons can use on cream. */
  greenDeep: '#007000',
  /** BuildSD's red. */
  deny: '#C60C30',
  /** A deeper red for small text. */
  denyText: '#B00A2A',
  /** Keyboard focus ring (BuildSD's blue). */
  focus: '#000099',
  /** BuildSD's orange, for the streak flame and small accents. */
  flame: '#F99C24',
} as const

/** Land-use map colours: the key every card, tile and leaderboard row is colour-coded with. */
export const LAND_USE_COLOR = {
  residential: '#FDB913',
  'mixed-use': '#F08B32',
  commercial: '#D9482E',
  civic: '#018C9B',
  /** Not on BuildSD's map: our own purple, kept apart from the other five. */
  healthcare: '#8E5CB5',
  park: '#7BC24D',
} as const

export const FONT = {
  /** Wordmark, titles, building names, big numerals. */
  display: '"Orelega One", Georgia, "Times New Roman", serif',
  /** Everything else. */
  text: 'Barlow, "Helvetica Neue", Arial, sans-serif',
  /** Rubber stamps and tight numerals. */
  condensed: '"Barlow Condensed", "Arial Narrow", sans-serif',
  /** The note a building leaves you when you match. */
  hand: '"La Belle Aurore", "Segoe Script", cursive',
} as const
