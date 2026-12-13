import type { PlayerNumbers } from '../game/game'

const count = (n: number) => n.toLocaleString('en-US')

/** The player's all-time numbers on the You page: approvals, denials, matches and the longest streak. */
export function YourNumbers({ numbers }: { numbers: PlayerNumbers }) {
  const { approved, denied, matches, bestStreak, yesBack } = numbers
  return (
    <section className="you-section" aria-labelledby="you-numbers">
      <h2 id="you-numbers" className="you-heading">Your numbers</h2>
      {approved + denied + matches === 0 ? (
        <p className="you-note">Your approvals, matches and longest streak show up here once you start swiping.</p>
      ) : (
        <>
          <dl className="your-numbers">
            <div>
              <dt>Approved</dt>
              <dd>{count(approved)}</dd>
            </div>
            <div>
              <dt>Denied</dt>
              <dd>{count(denied)}</dd>
            </div>
            <div>
              <dt>Matches</dt>
              <dd>{count(matches)}</dd>
            </div>
            <div>
              <dt>Longest streak</dt>
              <dd>
                {count(bestStreak)}
                <small> {bestStreak === 1 ? 'day' : 'days'}</small>
              </dd>
            </div>
          </dl>
          {yesBack !== null && (
            <p className="you-note">
              Buildings approve you back <strong>{yesBack === 0 && matches > 0 ? 'less than 1%' : `${yesBack}%`}</strong> of the time.
            </p>
          )}
        </>
      )}
    </section>
  )
}
