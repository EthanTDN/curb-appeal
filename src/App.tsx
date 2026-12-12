import { useCallback, useMemo, useState } from 'react'
import { buildings as allBuildings } from './data/buildings'
import type { Building } from './data/schema'
import { deck, isMatched, swipe, swipesLeft, type Direction } from './game/game'
import { browserStorage, clearState, loadState, saveState, type KeyValue } from './game/storage'
import { Deck } from './components/Deck'
import { AllCaughtUp, OutOfSwipes } from './components/EmptyStates'
import { MatchScreen } from './components/MatchScreen'
import { Portfolio } from './components/Portfolio'
import { ProfileSheet } from './components/ProfileSheet'

interface Props {
  buildings?: Building[]
  storage?: KeyValue
  rand?: () => number
  now?: () => Date
}

const realNow = () => new Date()

export default function App({ buildings = allBuildings, storage, rand = Math.random, now = realNow }: Props) {
  const kv = useMemo(() => storage ?? browserStorage(), [storage])
  const [state, setState] = useState(() => loadState(kv, now()))
  const [view, setView] = useState<'swipe' | 'portfolio'>('swipe')
  const [profile, setProfile] = useState<Building | null>(null)
  const [match, setMatch] = useState<Building | null>(null)

  const cards = deck(state, buildings, now())
  const left = swipesLeft(state, now())

  const decide = (b: Building, direction: Direction) => {
    const r = swipe(state, b, direction, now(), rand)
    if (!r.ok) return
    saveState(kv, r.state)
    setState(r.state)
    if (r.matched) setMatch(b)
  }

  const closeProfile = useCallback(() => setProfile(null), [])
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
        <span className="swipes-left" aria-live="polite">
          {left} {left === 1 ? 'swipe' : 'swipes'} left
        </span>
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
          <Deck cards={cards} onDecide={decide} onOpen={setProfile} keysEnabled={!profile && !match} />
        )}
      </main>

      {profile && <ProfileSheet building={profile} matched={isMatched(state, profile.id)} onClose={closeProfile} />}
      {match && <MatchScreen building={match} onKeepSwiping={keepSwiping} onPortfolio={goPortfolio} />}
    </div>
  )
}
