// Combines progress from two devices for the same signed-in player (see "Signed-in players"
// in API.md). Pure, so the app and the API Worker can share it and always agree.
//
// The result is the same whichever state comes first, and merging it again with either input
// changes nothing, so repeated or out-of-order syncs are safe.
import { DAILY_APPROVALS, DAILY_SEEN, approvedToday, bestStreak, rollover, streakOf, type GameState, type LastSwipe, type Match, type Streak, type Undo } from './game'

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
  if (streak) merged.streak = streak
  const last = laterSwipe(x.last, y.last, x.day)
  if (last && seen.includes(last.id)) merged.last = last
  // Kept even if its building fell to the cap above: the undo was still used today.
  const undo = mergeUndo(x.undo, y.undo, x.day)
  if (undo) merged.undo = undo
  return merged
}

/** Today's most recent decision on either device. */
export function laterSwipe(a: LastSwipe | undefined, b: LastSwipe | undefined, today: string): LastSwipe | undefined {
  const [p, q] = [a, b].map((s) => (s?.day === today ? { day: s.day, id: s.id, direction: s.direction, at: s.at } : undefined))
  if (!p || !q) return p ?? q
  const order = Date.parse(p.at) - Date.parse(q.at) || p.id.localeCompare(q.id) || p.direction.localeCompare(q.direction)
  return order >= 0 ? p : q
}

/**
 * Today's undo, used on either device: there is one a day for the player, not one per device.
 * If both devices used theirs, the one whose building was decided again is kept (that
 * decision is already in the lists above), then the smaller id, so the order doesn't matter.
 */
export function mergeUndo(a: Undo | undefined, b: Undo | undefined, today: string): Undo | undefined {
  const [p, q] = [a, b].map((u) => (u?.day === today ? (u.redone ? { day: today, id: u.id, redone: true } : { day: today, id: u.id }) : undefined))
  if (!p || !q) return p ?? q
  if (p.id === q.id) return p.redone ? p : q
  if (!!p.redone !== !!q.redone) return p.redone ? p : q
  return p.id < q.id ? p : q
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
  const later = a.lastDay !== b.lastDay ? (a.lastDay > b.lastDay ? a : b) : a.count >= b.count ? a : b
  // The record is the longest either device has seen, even if that streak has since ended.
  const best = Math.max(bestStreak(a), bestStreak(b))
  return streakOf(later.count, later.lastDay, best)
}
