// What a screen reader is told after each swipe: what happened, and what's on top now.
// Pure, so the wording is unit tested. The app puts the sentence in a polite live region.
import type { Building } from '../data/schema'
import { DAILY_SEEN, type DayEnd, type Direction } from './game'

export interface SwipeNews {
  building: Building
  direction: Direction
  matched: boolean
  /** Approvals left today, after this swipe. */
  approvalsLeft: number
  /** The card now on top, or null when there is nothing more to swipe today. */
  next: Building | null
  /** Why today's swiping is over, if a daily limit ended it. */
  end: DayEnd | null
}

/** Said when the Undo button brings a denied building back. */
export function announceUndo(building: Building): string {
  return `${building.name}, ${building.neighborhood}, is back on top. That was today's undo.`
}

export function announceSwipe(news: SwipeNews): string {
  const said: string[] = []
  if (news.direction === 'deny') said.push(`Denied ${news.building.name}.`)
  else if (news.matched) said.push(`Approved ${news.building.name}. It's a match: it approved you back.`)
  else said.push(`Approved ${news.building.name}. No match this time.`)

  if (news.end === 'out-of-approvals') said.push("That's all your approvals for today.")
  else if (news.end === 'seen-limit') said.push(`You've seen today's ${DAILY_SEEN} buildings.`)
  else if (!news.next) said.push("You've seen every building for today.")
  else {
    // The count in the top bar changes silently, so an approval says what's left.
    if (news.direction === 'approve') said.push(`${news.approvalsLeft} ${news.approvalsLeft === 1 ? 'approval' : 'approvals'} left.`)
    said.push(`Next: ${news.next.name}, ${news.next.neighborhood}.`)
  }
  return said.join(' ')
}
