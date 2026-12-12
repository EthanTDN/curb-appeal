// What the browser's tab, its history list and a screen reader's "which page is this" say.

export const GAME_NAME = 'Curb Appeal'

const PAGES = {
  swipe: null,
  portfolio: 'Your portfolio',
  leaderboards: 'Leaderboards',
  you: 'You',
  team: 'Team stats',
} as const

export type View = keyof typeof PAGES

/** The open building's name if a profile is showing, else the page's, then the game's name. */
export function pageTitle(view: View, buildingName?: string | null): string {
  const part = buildingName || PAGES[view]
  return part ? `${part} | ${GAME_NAME}` : GAME_NAME
}
