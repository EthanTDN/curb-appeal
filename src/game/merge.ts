// Combines progress from two devices for the same signed-in player (see "Signed-in players"
// in API.md). Pure, so the app and the API Worker can share it and always agree.
//
// The result is the same whichever state comes first, and merging it again with either input
// changes nothing, so repeated or out-of-order syncs are safe.
import { DAILY_SWIPES, rollover, type GameState, type Match, type Streak } from './game'

export function mergeProgress(a: GameState, b: GameState, now: Date): GameState {
  // Swipes from an earlier day no longer matter: both start from today.
  const x = rollover(a, now)
  const y = rollover(b, now)

  const seen = [...new Set([...x.seenToday, ...y.seenToday])].sort().slice(0, DAILY_SWIPES)
  const merged: GameState = {
    version: 1,
    day: x.day,
    swipesToday: Math.min(DAILY_SWIPES, Math.max(x.swipesToday, y.swipesToday, seen.length)),
    seenToday: seen,
    matches: mergeMatches(x.matches, y.matches),
    // All-time counts can't be split by device, so take the larger of each rather than adding
    // (adding would double count every time the same device syncs again).
    totals: {
      approved: Math.max(x.totals.approved, y.totals.approved),
      denied: Math.max(x.totals.denied, y.totals.denied),
    },
  }
  const streak = laterStreak(x.streak, y.streak)
  return streak ? { ...merged, streak } : merged
}

/** Every building matched on either device, once, with the earliest match time. */
export function mergeMatches(a: readonly Match[], b: readonly Match[]): Match[] {
  const earliest = new Map<string, Match>()
  for (const m of [...a, ...b]) {
    const kept = earliest.get(m.id)
    if (!kept || Date.parse(m.at) < Date.parse(kept.at)) earliest.set(m.id, m)
  }
  return [...earliest.values()].sort((p, q) => Date.parse(p.at) - Date.parse(q.at) || p.id.localeCompare(q.id))
}

/** The streak from the device that swiped most recently; on the same day, the longer one. */
export function laterStreak(a?: Streak, b?: Streak): Streak | undefined {
  if (!a || !b) return a ?? b
  if (a.lastDay !== b.lastDay) return a.lastDay > b.lastDay ? a : b
  return a.count >= b.count ? a : b
}
