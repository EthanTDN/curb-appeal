import { useCallback, useMemo, useState } from 'react'
import type { LoadLeaderboard } from './api/leaderboard'
import type { SwipeSender } from './api/sender'
import type { LoadTeamStats } from './api/team'
import { useTeamAccess } from './api/useTeamAccess'
import type { AuthService } from './auth/auth'
import { useAccount } from './auth/useAccount'
import type { Building } from './data/schema'
import { DAILY_SEEN, approvalsLeft, currentStreak, dayEnd, deck, isMatched, seenLeft, streakDoneToday, swipe, type Direction } from './game/game'
import { isTheirType, matchChance } from './game/fit'
import { matchedBuildings } from './game/portfolio'
import { reactionLine } from './game/reaction'
import { clearProfile, loadProfile, saveProfile, type PlayerProfile } from './game/profile'
import { browserStorage, clearState, loadState, markIntroSeen, saveState, shouldShowIntro, type KeyValue } from './game/storage'
import { AccountSheet } from './components/AccountSheet'
import { Avatar } from './components/Avatar'
import { Deck } from './components/Deck'
import { AllCaughtUp, DayOver } from './components/EmptyStates'
import { Intro } from './components/Intro'
import { Leaderboards } from './components/Leaderboards'
import { MatchScreen } from './components/MatchScreen'
import { Portfolio } from './components/Portfolio'
import { ProfilePage } from './components/ProfilePage'
import { ProfileSheet } from './components/ProfileSheet'
import { TeamStats } from './components/TeamStats'

interface Props {
  buildings: Building[]
  storage?: KeyValue
  rand?: () => number
  now?: () => Date
  /** BuildSD sign-in; null when this build has no Firebase settings. */
  auth?: AuthService | null
  /** Sends swipes to the API for the leaderboards; without one the game just doesn't report them. */
  sender?: SwipeSender | null
  /** Fetches leaderboards from the API; without one the app has no leaderboards page. */
  leaderboards?: LoadLeaderboard | null
  /** Fetches the team-only stats; the API refuses accounts that aren't on BuildSD's team list. */
  teamStats?: LoadTeamStats | null
}

const realNow = () => new Date()

export default function App({ buildings, storage, rand = Math.random, now = realNow, auth = null, sender = null, leaderboards = null, teamStats = null }: Props) {
  const kv = useMemo(() => storage ?? browserStorage(), [storage])
  const [state, setState] = useState(() => loadState(kv, now()))
  const [view, setView] = useState<'swipe' | 'portfolio' | 'you' | 'leaderboards' | 'team'>('swipe')
  const [player, setPlayer] = useState(() => loadProfile(kv))
  const [profile, setProfile] = useState<Building | null>(null)
  const [match, setMatch] = useState<Building | null>(null)
  const [accountOpen, setAccountOpen] = useState(false)
  const [intro, setIntro] = useState(() => shouldShowIntro(kv))
  const account = useAccount(auth, kv)
  const uid = account.state.status === 'signed-in' ? account.state.user.uid : null
  // Asked only once the portfolio is open: that's where the link to the team page lives.
  const onTeam = useTeamAccess(teamStats, uid, view === 'portfolio' || view === 'team')

  const left = approvalsLeft(state, now())
  const end = dayEnd(state, now())
  // Only the buildings the player can still reach today.
  const cards = deck(state, buildings, now()).slice(0, seenLeft(state, now()))
  const seenToday = DAILY_SEEN - seenLeft(state, now())
  // Counts only buildings still in the game: a match with a retired building is no longer shown.
  const matchCount = matchedBuildings(state, buildings).length
  const streak = currentStreak(state, now())
  const streakSafe = streakDoneToday(state, now())

  const decide = (b: Building, direction: Direction) => {
    const r = swipe(state, b, direction, now(), rand, matchChance(b, player))
    if (!r.ok) return
    saveState(kv, r.state)
    setState(r.state)
    sender?.record({ building: b.id, direction, matched: r.matched, day: r.state.day })
    if (r.matched) setMatch(b)
  }

  const closeProfile = useCallback(() => setProfile(null), [])
  const closeAccount = useCallback(() => setAccountOpen(false), [])
  const openAccount = () => {
    account.activate()
    setAccountOpen(true)
  }
  const finishIntro = useCallback(() => {
    markIntroSeen(kv)
    setIntro(false)
  }, [kv])
  const keepSwiping = useCallback(() => setMatch(null), [])
  const updateProfile = (p: PlayerProfile | null) => {
    if (p) saveProfile(kv, p)
    else clearProfile(kv)
    setPlayer(p)
  }
  const goPortfolio = () => {
    setMatch(null)
    setView('portfolio')
  }
  const goLeaderboards = leaderboards ? () => setView('leaderboards') : undefined

  return (
    <div className="app">
      <header className="topbar">
        <button type="button" className="wordmark" onClick={() => setView('swipe')} aria-label="Curb Appeal, back to swiping">
          Curb Appeal
        </button>
        <div className="status">
          <span className="swipes-left" aria-live="polite">
            <span className="status-main">{left} {left === 1 ? 'approval' : 'approvals'}</span>
            <span className="status-extra"> left</span>
          </span>
          {streak > 0 && (
            <span className={`streak${streakSafe ? '' : ' is-pending'}`}>
              <span className="status-main">
                <svg viewBox="0 0 12 14" aria-hidden="true"><path d="M6 .8c.4 2.3 2 3.4 3.2 5A4.6 4.6 0 0 1 6 13.2a4.6 4.6 0 0 1-3.2-7.9c.2 1.3.8 2 1.6 2.4C4 5.5 4.6 2.6 6 .8Z" /></svg>
                {streak}-day
              </span>
              <span className="status-extra"> streak</span>
              {streakSafe ? null : <span className="visually-hidden">, swipe today to keep it</span>}
            </span>
          )}
        </div>
        <button
          type="button"
          className={`nav-portfolio${view === 'portfolio' ? ' is-active' : ''}`}
          onClick={() => setView(view === 'portfolio' ? 'swipe' : 'portfolio')}
        >
          {view === 'portfolio' ? 'Swipe' : (
            <>
              <svg className="nav-icon" viewBox="0 0 20 20" aria-hidden="true">
                <rect x="5.5" y="2.5" width="11" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <rect x="2.5" y="4.5" width="11" height="14" rx="2" fill="var(--wall)" stroke="currentColor" strokeWidth="1.8" />
              </svg>
              <span className="nav-word">Portfolio</span>{' '}
              {matchCount}
            </>
          )}
        </button>
        <button
          type="button"
          className={`nav-you${view === 'you' ? ' is-active' : ''}`}
          onClick={() => setView(view === 'you' ? 'swipe' : 'you')}
          aria-label={player ? 'Your profile' : 'Make your profile'}
        >
          {player ? (
            <Avatar id={player.avatar} size={36} />
          ) : (
            <svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
              <circle cx="18" cy="18" r="16.5" fill="var(--wall)" stroke="var(--ink)" strokeWidth="2" />
              <circle cx="18" cy="14" r="5" fill="none" stroke="var(--ink)" strokeWidth="2.2" />
              <path d="M9.5 27c1.5-4.5 4.8-7 8.5-7s7 2.5 8.5 7" fill="none" stroke="var(--ink)" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          )}
        </button>
      </header>

      <main className="main">
        {view === 'you' ? (
          <ProfilePage profile={player} onSave={updateProfile} onDelete={() => updateProfile(null)} />
        ) : view === 'leaderboards' && leaderboards ? (
          <Leaderboards load={leaderboards} buildings={buildings} onOpen={setProfile} onBack={() => setView('swipe')} />
        ) : view === 'team' && teamStats && onTeam ? (
          <TeamStats load={teamStats} buildings={buildings} onBack={() => setView('portfolio')} />
        ) : view === 'portfolio' || view === 'team' ? (
          <Portfolio
            state={state}
            buildings={buildings}
            onOpen={setProfile}
            account={account.state}
            onAccount={openAccount}
            hasProfile={!!player}
            onProfile={() => setView('you')}
            onLeaderboards={goLeaderboards}
            onTeamStats={onTeam ? () => setView('team') : undefined}
            onBack={() => setView('swipe')}
            onReset={() => {
              clearState(kv)
              setState(loadState(kv, now()))
              setView('swipe')
            }}
          />
        ) : end ? (
          <DayOver reason={end} approvalsLeft={left} now={now} onPortfolio={goPortfolio} onLeaderboards={goLeaderboards} />
        ) : cards.length === 0 ? (
          <AllCaughtUp onPortfolio={goPortfolio} onLeaderboards={goLeaderboards} />
        ) : (
          <Deck
            cards={cards}
            position={{ n: seenToday + 1, of: seenToday + cards.length }}
            onDecide={decide}
            onOpen={setProfile}
            keysEnabled={!profile && !match && !accountOpen && !intro}
          />
        )}
      </main>

      {profile && <ProfileSheet building={profile} matched={isMatched(state, profile.id)} theirType={isTheirType(profile, player)} onClose={closeProfile} />}
      {accountOpen && auth && <AccountSheet state={account.state} service={auth} onClose={closeAccount} />}
      {intro && <Intro onDone={finishIntro} />}
      {match && <MatchScreen building={match} reaction={reactionLine(match, player)} onKeepSwiping={keepSwiping} onPortfolio={goPortfolio} />}
    </div>
  )
}
