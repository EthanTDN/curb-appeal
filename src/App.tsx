import { useCallback, useMemo, useState } from 'react'
import { firebaseAuthService, firebaseSettings, type AuthService } from './auth/auth'
import { useAccount } from './auth/useAccount'
import { buildings as allBuildings } from './data/buildings'
import type { Building } from './data/schema'
import { currentStreak, deck, isMatched, streakDoneToday, swipe, swipesLeft, type Direction } from './game/game'
import { browserStorage, clearState, loadState, markIntroSeen, saveState, shouldShowIntro, type KeyValue } from './game/storage'
import { AccountSheet } from './components/AccountSheet'
import { Deck } from './components/Deck'
import { AllCaughtUp, OutOfSwipes } from './components/EmptyStates'
import { Intro } from './components/Intro'
import { MatchScreen } from './components/MatchScreen'
import { Portfolio } from './components/Portfolio'
import { ProfileSheet } from './components/ProfileSheet'

interface Props {
  buildings?: Building[]
  storage?: KeyValue
  rand?: () => number
  now?: () => Date
  /** BuildSD sign-in; null when this build has no Firebase settings. */
  auth?: AuthService | null
}

const realNow = () => new Date()
const settings = firebaseSettings()
const defaultAuth = settings ? firebaseAuthService(settings) : null

export default function App({ buildings = allBuildings, storage, rand = Math.random, now = realNow, auth = defaultAuth }: Props) {
  const kv = useMemo(() => storage ?? browserStorage(), [storage])
  const [state, setState] = useState(() => loadState(kv, now()))
  const [view, setView] = useState<'swipe' | 'portfolio'>('swipe')
  const [profile, setProfile] = useState<Building | null>(null)
  const [match, setMatch] = useState<Building | null>(null)
  const [accountOpen, setAccountOpen] = useState(false)
  const [intro, setIntro] = useState(() => shouldShowIntro(kv))
  const account = useAccount(auth, kv)

  const cards = deck(state, buildings, now())
  const left = swipesLeft(state, now())
  const streak = currentStreak(state, now())
  const streakSafe = streakDoneToday(state, now())

  const decide = (b: Building, direction: Direction) => {
    const r = swipe(state, b, direction, now(), rand)
    if (!r.ok) return
    saveState(kv, r.state)
    setState(r.state)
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
  const goPortfolio = () => {
    setMatch(null)
    setView('portfolio')
  }

  return (
    <div className="app">
      <header className="topbar">
        <button type="button" className="wordmark" onClick={() => setView('swipe')} aria-label="Curb Appeal, back to swiping">
          Curb Appeal
        </button>
        <div className="status">
          <span className="swipes-left" aria-live="polite">
            {left} {left === 1 ? 'swipe' : 'swipes'} left
          </span>
          {streak > 0 && (
            <span className={`streak${streakSafe ? '' : ' is-pending'}`}>
              <svg viewBox="0 0 12 14" aria-hidden="true"><path d="M6 .8c.4 2.3 2 3.4 3.2 5A4.6 4.6 0 0 1 6 13.2a4.6 4.6 0 0 1-3.2-7.9c.2 1.3.8 2 1.6 2.4C4 5.5 4.6 2.6 6 .8Z" /></svg>
              {streak}-day streak{streakSafe ? '' : <span className="visually-hidden">, swipe today to keep it</span>}
            </span>
          )}
        </div>
        <button
          type="button"
          className={`nav-portfolio${view === 'portfolio' ? ' is-active' : ''}`}
          onClick={() => setView(view === 'portfolio' ? 'swipe' : 'portfolio')}
        >
          {view === 'portfolio' ? 'Swipe' : `Portfolio ${state.matches.length}`}
        </button>
      </header>

      <main className="main">
        {view === 'portfolio' ? (
          <Portfolio
            state={state}
            buildings={buildings}
            onOpen={setProfile}
            account={account.state}
            onAccount={openAccount}
            onBack={() => setView('swipe')}
            onReset={() => {
              clearState(kv)
              setState(loadState(kv, now()))
              setView('swipe')
            }}
          />
        ) : left === 0 ? (
          <OutOfSwipes now={now} onPortfolio={goPortfolio} />
        ) : cards.length === 0 ? (
          <AllCaughtUp onPortfolio={goPortfolio} />
        ) : (
          <Deck cards={cards} onDecide={decide} onOpen={setProfile} keysEnabled={!profile && !match && !accountOpen && !intro} />
        )}
      </main>

      {profile && <ProfileSheet building={profile} matched={isMatched(state, profile.id)} onClose={closeProfile} />}
      {accountOpen && auth && <AccountSheet state={account.state} service={auth} onClose={closeAccount} />}
      {intro && <Intro onDone={finishIntro} />}
      {match && <MatchScreen building={match} onKeepSwiping={keepSwiping} onPortfolio={goPortfolio} />}
    </div>
  )
}
