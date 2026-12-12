// Dates for the API, as YYYY-MM-DD strings. Weeks and months follow San Diego's calendar.

export const SAN_DIEGO = 'America/Los_Angeles'

const sanDiegoFormat = new Intl.DateTimeFormat('en-CA', { timeZone: SAN_DIEGO, year: 'numeric', month: '2-digit', day: '2-digit' })

/** Today's date in San Diego. */
export function sanDiegoDay(now: Date): string {
  return sanDiegoFormat.format(now)
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** True for a real calendar date written YYYY-MM-DD. */
export function isDay(s: unknown): s is string {
  if (typeof s !== 'string' || !DAY.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export interface Range {
  from: string
  to: string
}

/** Monday to Sunday of the week containing `day`. */
export function weekOf(day: string): Range {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay() // 0 = Sunday
  const from = addDays(day, -((weekday + 6) % 7))
  return { from, to: addDays(from, 6) }
}

/** First to last day of the month containing `day`. */
export function monthOf(day: string): Range {
  const [y, m] = day.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const ym = day.slice(0, 7)
  return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, '0')}` }
}
