import { useEffect, useState } from 'react'
import type { LoadTeamStats } from './team'

/**
 * Whether the signed-in account may see the team stats. The API decides (its team list isn't in
 * the app); this asks once per account, and only once `wanted` is true, so players who never
 * open the portfolio never make the request.
 */
export function useTeamAccess(load: LoadTeamStats | null, uid: string | null, wanted: boolean): boolean {
  const [checked, setChecked] = useState<{ uid: string; allowed: boolean } | null>(null)
  const known = checked !== null && checked.uid === uid

  useEffect(() => {
    if (!load || !uid || !wanted || known) return
    let current = true
    load('week', 'current').then(
      (stats) => current && setChecked({ uid, allowed: stats !== null }),
      () => current && setChecked({ uid, allowed: false }),
    )
    return () => {
      current = false
    }
  }, [load, uid, wanted, known])

  return known && checked.allowed
}
