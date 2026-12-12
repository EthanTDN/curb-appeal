import { useState } from 'react'
import type { AccountState } from '../auth/useAccount'
import type { PlayerNumbers } from '../game/game'
import type { PlayerProfile } from '../game/profile'
import { shareGame, type LinkOutcome, type shareProfile } from '../share/share'
import { InstallRow, type InstallOffer } from './InstallHint'
import { ProfilePage } from './ProfilePage'
import { SoundSwitch } from './SoundSwitch'
import { YourNumbers } from './YourNumbers'

/**
 * Everything about the player: their dating profile, their BuildSD account, the game's
 * settings, and starting over.
 */
const GAME_SHARED: Record<LinkOutcome, string> = {
  shared: 'Shared',
  copied: 'Link copied',
  cancelled: '',
  failed: "Couldn't copy the link on this device.",
}

/** Passes the game on to a friend: the share sheet on a phone, a copied link on a computer. */
function ShareGameRow({ link, share }: { link: string; share: typeof shareGame }) {
  const [outcome, setOutcome] = useState<LinkOutcome | null>(null)
  return (
    <div className="setting-row">
      <span>
        Share Curb Appeal
        <small role="status">{(outcome && GAME_SHARED[outcome]) || 'Send the game to a friend with opinions about buildings.'}</small>
      </span>
      <button type="button" className="btn btn-small" onClick={async () => setOutcome(await share(link))}>Share</button>
    </div>
  )
}

export function YouPage({ profile, onSave, onDelete, share, gameLink, onShareGame = shareGame, startInEditor = false, account = { status: 'off' }, onAccount = () => {}, onHowToPlay, onTeamStats, onReset, savedToAccount = false, install, countsSwipes = false, numbers }: {
  profile: PlayerProfile | null
  onSave: (p: PlayerProfile) => void
  onDelete: () => void
  /** Injected in tests. */
  share?: typeof shareProfile
  /** The game's own address, to pass on to a friend. Without one, sharing the game isn't offered. */
  gameLink?: string
  /** Injected in tests. */
  onShareGame?: typeof shareGame
  /** Open on the profile editor: the player came here by tapping "Make profile". */
  startInEditor?: boolean
  account?: AccountState
  onAccount?: () => void
  /** Shows the first-visit intro again. */
  onHowToPlay: () => void
  /** Opens the team-only stats; given only when the signed-in account is on BuildSD's team. */
  onTeamStats?: () => void
  onReset: () => void
  /** Progress is being saved to the signed-in account, so a reset reaches every device. */
  savedToAccount?: boolean
  /** Offers to install the game, where the browser can. */
  install?: InstallOffer
  /** This build reports swipes for the leaderboards (API.md). */
  countsSwipes?: boolean
  /** All-time approvals, denials, matches and longest streak. */
  numbers?: PlayerNumbers
}) {
  const [confirming, setConfirming] = useState(false)
  return (
    <ProfilePage profile={profile} onSave={onSave} onDelete={onDelete} share={share} startInEditor={startInEditor}>
      {numbers && <YourNumbers numbers={numbers} />}
      {account.status !== 'off' && (
        <section className="you-section" aria-labelledby="you-account">
          <h2 id="you-account" className="you-heading">BuildSD account</h2>
          <div className="account-row">
            {account.status === 'signed-in' ? (
              <>
                <p>Signed in as <strong>{account.user.displayName || account.user.email}</strong></p>
                <button type="button" className="btn btn-small" onClick={onAccount}>Account</button>
              </>
            ) : (
              <>
                <p>Sign in to save your portfolio and dating profile, and take them to any device.</p>
                <button type="button" className="btn btn-small btn-primary" onClick={onAccount}>Sign in</button>
              </>
            )}
          </div>
          {account.status === 'signed-in' && savedToAccount && (
            <p className="you-note">Your portfolio and dating profile are saved to this account. Your name stays on this device.</p>
          )}
          {onTeamStats && (
            <div className="account-row">
              <p><strong>BuildSD team:</strong> every building’s approvals and denials.</p>
              <button type="button" className="btn btn-small" onClick={onTeamStats}>Team stats</button>
            </div>
          )}
        </section>
      )}

      <section className="you-section" aria-labelledby="you-settings">
        <h2 id="you-settings" className="you-heading">Settings</h2>
        <SoundSwitch />
        <div className="setting-row">
          <span>
            How to play
            <small>Swiping, matches and the daily limit, in three steps.</small>
          </span>
          <button type="button" className="btn btn-small" onClick={onHowToPlay}>Show me</button>
        </div>
        {gameLink && <ShareGameRow link={gameLink} share={onShareGame} />}
        {install && <InstallRow {...install} />}
      </section>

      <section className="you-section" aria-labelledby="you-reset">
        <h2 id="you-reset" className="you-heading">Start over</h2>
        <p className="you-note">
          Resetting removes every match from your portfolio{savedToAccount ? ', on every device' : ''}. Your dating profile stays.
        </p>
        <button
          type="button"
          className={`reset${confirming ? ' is-confirming' : ''}`}
          onClick={() => (confirming ? onReset() : setConfirming(true))}
          onBlur={() => setConfirming(false)}
        >
          {confirming ? (savedToAccount ? 'Tap again to remove all matches, on every device' : 'Tap again to remove all matches') : 'Reset progress'}
        </button>
      </section>

      <div className="about">
        <p>
          Curb Appeal is made for readers of <a href="https://buildsd.org/">BuildSD</a>, which covers what’s getting built in San Diego.
        </p>
        {/* What is kept about the player, in plain words. API.md has the detail. */}
        {(countsSwipes || !savedToAccount) && (
          <p>
            {countsSwipes && 'Your swipes are counted for the leaderboards with nothing that says who you are: no name, no email. '}
            {/* Signed in and saving: the account section above already says where things are kept. */}
            {!savedToAccount && `Your portfolio and dating profile stay on this device${account.status === 'off' ? '' : ' unless you sign in'}.`}
          </p>
        )}
      </div>
    </ProfilePage>
  )
}
