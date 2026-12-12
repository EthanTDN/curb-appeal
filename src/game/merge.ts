// Combines progress from two devices for the same signed-in player (see "Signed-in players"
// in API.md). Pure, so the app and the API Worker can share it and always agree.
//
// The result is the same whichever state comes first, and merging it again with either input
// changes nothing, so repeated or out-of-order syncs are safe.
import { DAILY_APPROVALS, DAILY_SEEN, approvedToday, rollover, type GameState, type Match, type Streak } from './game'

export function mergeProgress(a: GameState, b: GameState, now: Date): GameState {
  // Swipes from an earlier day no longer matter: both start from today.
  const x = rollover(a, now)
  const y = rollover(b, now)

  // Today's approvals and buildings seen are unions, each capped at its daily limit.
  // Approved buildings are kept first so the seen cap never drops one of them.
  const approved = [...new Set([...approvedToday(x), ...approvedToday(y)])].sort().slice(0, DAILY_APPROVALS)
  const others = [...new Set([...x.seenToday, ...y.seenToday])].filter((id) => !approved.includes(id)).sort()
  const seen = [...approved, ...others].slice(0, DAILY_SEEN).sort()
  const matches = mergeMatches(x.matches, y.matches)
  const merged: GameState = {
    version: 1,
    day: x.day,
    swipesToday: seen.length,
    seenToday: seen,
    approvedToday: approved,
    matches,
    // All-time counts can't be split by device, so take the larger of each rather than adding
    // (adding would double count every time the same device syncs again).
    totals: {
      approved: Math.max(x.totals.approved, y.totals.approved),
      denied: Math.max(x.totals.denied, y.totals.denied),
    },
  }
  const lastSeen = mergeLastSeen(x.lastSeen, y.lastSeen, matches)
  if (Object.keys(lastSeen).length) merged.lastSeen = lastSeen
  const streak = laterStreak(x.streak, y.streak)
  return streak ? { ...merged, streak } : merged
}

/** The most recent day each building was shown on either device, leaving out matched buildings. */
export function mergeLastSeen(
  a: Record<string, string> = {},
  b: Record<string, string> = {},
  matches: readonly Match[] = [],
): Record<string, string> {
  const matched = new Set(matches.map((m) => m.id))
  const out: Record<string, string> = {}
  for (const id of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
    if (matched.has(id)) continue
    const days = [a[id], b[id]].filter(Boolean).sort()
    out[id] = days[days.length - 1]
  }
  return out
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
