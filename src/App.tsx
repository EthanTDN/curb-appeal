import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { LoadLeaderboard } from './api/leaderboard'
import type { SwipeSender } from './api/sender'
import type { ProgressSync, SyncOutcome } from './api/sync'
import type { LoadTeamStats } from './api/team'
import { useProgressSync } from './api/useProgressSync'
import { useTeamAccess } from './api/useTeamAccess'
import type { AuthService } from './auth/auth'
import { BackProvider, useBackCloses } from './back/BackContext'
import type { BackStack } from './back/backStack'
import { useAccount } from './auth/useAccount'
import type { Building } from './data/schema'
import { approvalsLeft, currentStreak, dayEnd, dayKey, daySummary, deckPosition, isMatched, newState, playerNumbers, rollover, streakDoneToday, streakMilestone, swipe, todaysDeck, undo, undoable, type Direction, type GameState } from './game/game'
import { announceSwipe, announceUndo } from './game/announce'
import { buildingOfTheDay } from './game/featured'
import { answerFeelings } from './game/chemistry'
import { isTheirType, matchChance, profileBoost } from './game/fit'
import { mergeProgress } from './game/merge'
import { matchedBuildings, matchedWhen } from './game/portfolio'
import { chatStatus, clearChats, loadChats, openChat, saveChats, unreadChats, type ChatEntry, type ChatLog } from './game/chatLog'
import { clearSeen, loadSeen, markSeen, saveSeen, seenOn, type SeenToday } from './game/seenToday'
import { hideTip, tipHidden, type Installer } from './install/install'
import { useInstallWay } from './install/useInstall'
import { browserAddress, buildingLink, gameLink, linkedBuildingId, sharePageLink, withBuilding, type Address } from './share/link'
import { SILENT, type SoundPlayer } from './sound/player'
import { SoundProvider, soundForClick } from './sound/SoundContext'
import { applyRecord, clearProfile, loadProfile, localRecord, saveProfile, type PlayerProfile } from './game/profile'
import { browserStorage, clearState, loadState, markIntroSeen, saveState, shouldShowIntro, type KeyValue } from './game/storage'
import { Deck } from './components/Deck'
import { lazyOverlay, lazyPage } from './components/lazyPage'
import { TabBar, type Tab } from './components/TabBar'
import { pageTitle } from './pageTitle'
import { onDemand } from './retryImport'

// The pages behind the other tabs load on demand, so the deck can start with less to download.
// A try after a failed download fetches the file afresh (retryImport.ts).
// They are fetched as soon as the deck is up (see the effect in App), so a tab opens at once.
const Leaderboards = lazyPage(onDemand(() => import('./components/Leaderboards'), (m) => m.Leaderboards))
const YouPage = lazyPage(onDemand(() => import('./components/YouPage'), (m) => m.YouPage))
const Portfolio = lazyPage(onDemand(() => import('./components/Portfolio'), (m) => m.Portfolio))
// Only BuildSD's team ever opens this page, so it waits until it's asked for.
const TeamStats = lazyPage(onDemand(() => import('./components/TeamStats'), (m) => m.TeamStats))
// What a first swipe doesn't need: the end-of-day screens, and the sheets and moments that open
// over the deck. They are fetched just after the deck is up, well before a first match.
const DayOver = lazyPage(onDemand(() => import('./components/EmptyStates'), (m) => m.DayOver))
const AllCaughtUp = lazyPage(onDemand(() => import('./components/EmptyStates'), (m) => m.AllCaughtUp))
const MatchScreen = lazyOverlay(onDemand(() => import('./components/MatchScreen'), (m) => m.MatchScreen))
const ProfileSheet = lazyOverlay(onDemand(() => import('./components/ProfileSheet'), (m) => m.ProfileSheet))
const AccountSheet = lazyOverlay(onDemand(() => import('./components/AccountSheet'), (m) => m.AccountSheet))
const Intro = lazyOverlay(onDemand(() => import('./components/Intro'), (m) => m.Intro))
const ChatSheet = lazyOverlay(onDemand(() => import('./components/ChatSheet'), (m) => m.ChatSheet))

/** What a building's full profile says about the player's own dating profile: nothing without one. */
const yourProfileFor = (b: Building, player: PlayerProfile | null) =>
  player ? { theirType: isTheirType(b, player), feelings: answerFeelings(b, player), boost: profileBoost(b, player) } : undefined

/** A first visit opens on the intro, so main.tsx fetches its code at page start, alongside the building list. */
export const preloadIntro = () => Intro.preload()

/** Fetches what opens over the deck or in its place. */
const preloadOverlays = () => Promise.all([DayOver.preload(), AllCaughtUp.preload(), MatchScreen.preload(), ProfileSheet.preload(), AccountSheet.preload(), Intro.preload(), ChatSheet.preload()])

/** Fetches everything on demand that every player can reach. Tests await it so all of it renders at once. */
export const preloadPages = (leaderboards = true) =>
  Promise.all([Portfolio.preload(), YouPage.preload(), leaderboards ? Leaderboards.preload() : undefined, preloadOverlays()])
/** How long after the deck appears the other pages are fetched. */
const PRELOAD_AFTER_MS = 800
/**
 * How long after the deck appears what opens over it is fetched: soon enough to be in hand for a
 * first match, late enough not to hold up the first screen while it draws.
 */
const OVERLAYS_AFTER_MS = 400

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
  /** Saves a signed-in player's progress to their account; without one, progress stays on the device. */
  progressSync?: ProgressSync | null
  /** Plays the game's sounds; without one the game is silent. */
  sound?: SoundPlayer | null
  /** The page's address, for links that open a building (?b=<id>). */
  address?: Address
  /** Offers "Add to Home Screen" where the browser allows it; without one it is never offered. */
  installer?: Installer | null
  /** The site answers /b/<id> with a preview page for that building (it has the API's Functions), so shared links use it. */
  sharePages?: boolean
  /** Makes the phone's Back button close what is open; without one Back does what the browser does. */
  backStack?: BackStack | null
}

const realNow = () => new Date()

export default function App({ buildings, storage, rand = Math.random, now = realNow, auth = null, sender = null, leaderboards = null, teamStats = null, progressSync = null, sound = null, address = browserAddress, installer = null, sharePages = false, backStack = null }: Props) {
  const kv = useMemo(() => storage ?? browserStorage(), [storage])
  const sfx = sound ?? SILENT
  const [state, setState] = useState(() => loadState(kv, now()))
  // The newest state, for code that runs outside a render (a reply from the account arriving).
  const latest = useRef(state)
  const commit = useCallback(
    (next: GameState) => {
      latest.current = next
      saveState(kv, next)
      setState(next)
    },
    [kv],
  )
  const [view, setView] = useState<'swipe' | 'portfolio' | 'you' | 'leaderboards' | 'team'>('swipe')
  // True when the You page was opened by an invitation to make a profile: it opens on the editor.
  const [startInEditor, setStartInEditor] = useState(false)
  const go = (to: typeof view) => {
    setStartInEditor(false)
    setView(to)
  }
  // The phone's Back button: from any other page to Swipe, and from the team's page to You,
  // where it was opened. (Sheets handle their own, in Dialog.)
  useBackCloses(backStack, () => go('swipe'), view !== 'swipe')
  useBackCloses(backStack, () => go('you'), view === 'team')
  const [player, setPlayer] = useState(() => loadProfile(kv))
  // The building whose full profile is open. A link (?b=<id>) opens one straight away; an id
  // this copy of the game doesn't know (mistyped, or retired) is ignored.
  const [profile, setProfile] = useState<Building | null>(() => {
    const id = linkedBuildingId(address.href())
    return (id && buildings.find((b) => b.id === id)) || null
  })
  // The address follows the open profile, so it can be copied and posted, and is clean again
  // once the profile closes.
  useEffect(() => {
    const follow = () => {
      const here = address.href()
      const next = withBuilding(here, profile?.id ?? null)
      if (next !== here) address.replace(next)
    }
    follow()
    // Back and Forward land on entries with addresses of their own; the open profile still decides.
    return address.onMove?.(follow)
  }, [profile, address])
  const linkTo = (b: Building) => (sharePages ? sharePageLink(address.href(), b.id) : buildingLink(address.href(), b.id))
  const [match, setMatch] = useState<Building | null>(null)
  // Chats with matches: the replies picked so far, per building. Kept on this device only.
  const [chats, setChats] = useState<ChatLog>(() => loadChats(kv))
  const [chat, setChat] = useState<Building | null>(null)
  const keepChats = (next: ChatLog) => {
    saveChats(kv, next)
    setChats(next)
  }
  // Today's matches whose profile has been opened: the portfolio stops calling them New.
  const [seen, setSeen] = useState<SeenToday | null>(() => loadSeen(kv))
  useEffect(() => {
    if (!profile) return
    const at = now()
    if (!daySummary(latest.current, at).matched.includes(profile.id)) return
    const next = markSeen(seen, profile.id, dayKey(at))
    if (next === seen) return
    saveSeen(kv, next)
    setSeen(next)
  }, [profile, seen, kv, now])
  const [accountOpen, setAccountOpen] = useState(false)
  const [intro, setIntro] = useState(() => shouldShowIntro(kv))
  const account = useAccount(auth, kv)
  const uid = account.state.status === 'signed-in' ? account.state.user.uid : null
  // Asked only once the You page is open: that's where the link to the team page lives.
  const onTeam = useTeamAccess(teamStats, uid, view === 'you' || view === 'team')

  const applySync = useCallback(
    (outcome: Extract<SyncOutcome, { status: 'merge' | 'replace' }>) => {
      const at = now()
      if (outcome.status === 'merge') commit(mergeProgress(latest.current, outcome.progress, at))
      else commit(outcome.progress ? rollover(outcome.progress, at) : newState(at))
      // The dating profile travels with the save but stands apart from it: the newer edit wins.
      const theirs = applyRecord(kv, outcome.profile ?? null)
      if (theirs.changed) setPlayer(theirs.profile)
    },
    [commit, now, kv],
  )
  const getState = useCallback(() => latest.current, [])
  const getProfile = useCallback(() => localRecord(kv), [kv])
  const saved = useProgressSync({ sync: progressSync, uid, getState, getProfile, apply: applySync })

  // Once the deck is on screen, fetch the pages behind the other tabs.
  const hasLeaderboards = !!leaderboards
  // For the leaderboards' "In your portfolio" marks. It stays on the device.
  const mine = useMemo(() => new Set(state.matches.map((m) => m.id)), [state.matches])
  useEffect(() => {
    // What can open over the deck is fetched first; the other tabs a moment later.
    const soon = window.setTimeout(() => void preloadOverlays(), OVERLAYS_AFTER_MS)
    const timer = window.setTimeout(() => void preloadPages(hasLeaderboards), PRELOAD_AFTER_MS)
    return () => {
      window.clearTimeout(soon)
      window.clearTimeout(timer)
    }
  }, [hasLeaderboards])

  const left = approvalsLeft(state, now())
  const end = dayEnd(state, now())
  // Only the buildings the player can still reach today.
  const cards = todaysDeck(state, buildings, now())
  // Counts only buildings still in the game: a match with a retired building is no longer shown.
  const matched = matchedBuildings(state, buildings)
  const matchCount = matched.length
  // Matches with a day of their chat waiting to be read.
  const unread = unreadChats(chats, matched.map((b) => b.id), dayKey(now()))
  const streak = currentStreak(state, now())
  const streakSafe = streakDoneToday(state, now())
  // The counters in the top bar only animate when they change, not when the page loads.
  const [startLeft] = useState(left)
  const [startSafe] = useState(streakSafe)

  // What a screen reader was last told (src/game/announce.ts).
  const [said, setSaid] = useState('')

  // The same building opens everyone's deck today, and wears a tag wherever it shows.
  const featured = buildingOfTheDay(buildings, dayKey(now()))?.id ?? null

  // "Second thoughts": the last swipe can be taken back once a day, if it was a denial.
  const undoId = undoable(state, now())
  const undoBuilding = undoId ? buildings.find((b) => b.id === undoId) : undefined
  // The building the Undo button just brought back, until it is decided again.
  const [back, setBack] = useState<string | null>(null)
  const takeBack = () => {
    const r = undo(latest.current, now())
    const b = r.ok ? buildings.find((x) => x.id === r.id) : undefined
    if (!r.ok || !b) return
    commit(r.state)
    saved.changed()
    setBack(b.id)
    setSaid(announceUndo(b))
  }
  // The keyboard shortcuts (arrows to decide, Z to undo) are off while a dialog is open.
  // The tab's title says where the player is: it's what the browser's history and tab list show.
  const profileName = profile?.name
  useEffect(() => {
    document.title = pageTitle(view, profileName)
  }, [view, profileName])
  const keys = !profile && !match && !accountOpen && !intro && !chat
  const second = undoBuilding ? { name: undoBuilding.name, onUndo: takeBack, keys } : undefined

  const decide = (b: Building, direction: Direction) => {
    const r = swipe(latest.current, b, direction, now(), rand, matchChance(b, player))
    if (!r.ok) return
    commit(r.state)
    saved.changed()
    setBack(null)
    const at = now()
    const over = dayEnd(r.state, at)
    const upcoming = over ? null : (todaysDeck(r.state, buildings, at)[0] ?? null)
    setSaid(announceSwipe({ building: b, direction, matched: r.matched, approvalsLeft: approvalsLeft(r.state, at), next: upcoming, end: over }))
    sender?.record({ building: b.id, direction, matched: r.matched, day: r.state.day })
    if (r.matched) {
      sfx.play('match')
      setMatch(b)
    } else if (over) {
      // The closing sound; brighter on the day a streak reaches a week, a month, a hundred days or a year.
      sfx.play(streakMilestone(currentStreak(r.state, at)) ? 'success' : 'dayOver')
    }
  }

  // Installing the game: offered on the You page, and once a day's swiping is over.
  const installWay = useInstallWay(installer)
  const [justInstalled, setJustInstalled] = useState(false)
  const [tipOff, setTipOff] = useState(() => tipHidden(kv))
  const install = {
    way: installWay,
    justInstalled,
    onInstall: () => {
      void installer?.prompt().then((yes) => {
        if (!yes) return
        sfx.play('success')
        setJustInstalled(true)
      })
    },
  }
  const installTip = tipOff
    ? undefined
    : {
        ...install,
        onHide: () => {
          hideTip(kv)
          setTipOff(true)
        },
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
    setView('swipe')
  }, [kv])
  const keepSwiping = useCallback(() => setMatch(null), [])
  // Opening a chat closes whatever it was opened from, so Back and Close lead to the game.
  const openChatWith = (b: Building) => {
    setProfile(null)
    setMatch(null)
    keepChats(openChat(chats, b.id, dayKey(now())))
    setChat(b)
  }
  const pickReply = (entry: ChatEntry) => {
    if (chat) keepChats({ ...chats, [chat.id]: entry })
  }
  const closeChat = useCallback(() => setChat(null), [])
  const skipIntro = useCallback(() => setIntro(false), [])
  const updateProfile = (p: PlayerProfile | null) => {
    if (p) {
      setPlayer(saveProfile(kv, p, now()))
      sfx.play('success')
    } else {
      clearProfile(kv, now())
      setPlayer(null)
    }
    // Signed in: the change goes to the account, and from there to the player's other devices.
    saved.changed()
  }
  const goPortfolio = () => {
    setMatch(null)
    go('portfolio')
  }
  const goLeaderboards = leaderboards ? () => go('leaderboards') : undefined
  // For the end-of-day screens.
  // The streak line promises tomorrow, so it only shows once today's swipe has kept the streak.
  const today = { summary: daySummary(state, now()), buildings, streak: streakSafe ? streak : 0, onOpen: setProfile, link: gameLink(address.href()) }
  const signedOut = account.state.status !== 'off' && account.state.status !== 'signed-in'
  // The team page is reached from the You page, so that tab stays lit while it shows.
  const tab: Tab = view === 'team' ? 'you' : view

  return (
    <BackProvider value={backStack}>
    <SoundProvider value={sfx}>
    <div className="app" onClickCapture={(e) => soundForClick(e, sfx)} onPointerDownCapture={sfx.unlock}>
      <header className="topbar">
        <button type="button" className="wordmark" onClick={() => go('swipe')} aria-label="Curb Appeal, back to swiping">
          Curb Appeal
        </button>
        <div className="status">
          <span className="swipes-left">
            <span className={`status-main${left !== startLeft ? ' tick' : ''}`} key={left}>{left} {left === 1 ? 'approval' : 'approvals'}</span>
            <span className="status-extra"> left</span>
          </span>
          {streak > 0 && (
            <span className={`streak${streakSafe ? '' : ' is-pending'}`}>
              <span className="status-main">
                <svg viewBox="0 0 12 14" aria-hidden="true" key={String(streakSafe)} className={streakSafe !== startSafe ? 'pop' : undefined}><path d="M6 .8c.4 2.3 2 3.4 3.2 5A4.6 4.6 0 0 1 6 13.2a4.6 4.6 0 0 1-3.2-7.9c.2 1.3.8 2 1.6 2.4C4 5.5 4.6 2.6 6 .8Z" /></svg>
                {streak}-day
              </span>
              <span className="status-extra"> streak</span>
              {streakSafe ? null : <span className="visually-hidden">, swipe today to keep it</span>}
            </span>
          )}
        </div>
      </header>

      <main className="main">
        <Suspense fallback={<p className="loading" role="status">Loading…</p>}>
        {view === 'leaderboards' && leaderboards ? (
          <Leaderboards load={leaderboards} buildings={buildings} mine={mine} onOpen={setProfile} onBack={() => go('swipe')} linkTo={linkTo} />
        ) : view === 'team' && teamStats && onTeam ? (
          <Suspense fallback={<p className="loading" role="status">Loading team stats…</p>}>
            <TeamStats load={teamStats} buildings={buildings} onBack={() => go('you')} />
          </Suspense>
        ) : view === 'you' || view === 'team' ? (
          <YouPage
            profile={player}
            numbers={playerNumbers(state)}
            startInEditor={startInEditor}
            onSave={updateProfile}
            onDelete={() => updateProfile(null)}
            account={account.state}
            onAccount={openAccount}
            onHowToPlay={() => setIntro(true)}
            gameLink={gameLink(address.href())}
            onTeamStats={onTeam ? () => go('team') : undefined}
            onReset={() => {
              clearState(kv)
              commit(newState(now()))
              // The chats belong to the matches, which are gone.
              clearChats(kv)
              clearSeen(kv)
              setSeen(null)
              setChats({})
              // Signed in: the account's saved game goes too, or it would come straight back.
              saved.reset()
              go('swipe')
            }}
            savedToAccount={uid !== null && saved.status !== 'off'}
            install={install}
            countsSwipes={sender !== null}
          />
        ) : view === 'portfolio' ? (
          <Portfolio
            state={state}
            buildings={buildings}
            now={now}
            onOpen={setProfile}
            hasProfile={!!player}
            onProfile={() => {
              setStartInEditor(true)
              setView('you')
            }}
            onBack={() => go('swipe')}
            savedToAccount={uid !== null && saved.status !== 'off'}
            onSignIn={signedOut ? openAccount : undefined}
            unread={unread}
            seen={seenOn(seen, dayKey(now()))}
          />
        ) : end ? (
          <DayOver reason={end} approvalsLeft={left} now={now} onPortfolio={goPortfolio} onLeaderboards={goLeaderboards} undo={second} install={installTip} {...today} />
        ) : cards.length === 0 ? (
          <AllCaughtUp onPortfolio={goPortfolio} onLeaderboards={goLeaderboards} undo={second} install={installTip} {...today} />
        ) : (
          <Deck
            cards={cards}
            position={deckPosition(state, cards.length, now())}
            undo={second}
            returned={back}
            featured={featured}
            onDecide={decide}
            onOpen={setProfile}
            keysEnabled={keys}
            hint={state.totals.approved + state.totals.denied === 0 && !intro && !profile}
          />
        )}
        </Suspense>
      </main>

      <TabBar current={tab} onGo={go} matchCount={matchCount} news={unread.size > 0} leaderboards={!!leaderboards} avatar={player?.avatar} />

      {/* For screen readers: what the last swipe did and what's on top now. Sighted players see
          the card fly, the stamp and the counter instead. */}
      <p className="visually-hidden announcer" aria-live="polite" aria-atomic="true">{said}</p>

      {profile && <ProfileSheet building={profile} matched={isMatched(state, profile.id)} when={matchedWhen(state, profile.id, now())} yourProfile={yourProfileFor(profile, player)} featured={profile.id === featured} link={linkTo(profile)} chat={isMatched(state, profile.id) ? { status: chatStatus(chats, profile.id, dayKey(now())), onOpen: () => openChatWith(profile) } : undefined} onClose={closeProfile} onUnavailable={closeProfile} />}
      {accountOpen && auth && <AccountSheet state={account.state} service={auth} saving={saved.status} onClose={closeAccount} onUnavailable={closeAccount} />}
      {/* Someone who followed a link to a building sees it first; the intro waits until it closes. */}
      {/* An intro that couldn't be fetched isn't marked as seen: it shows on the next visit. */}
      {intro && !profile && <Intro onDone={finishIntro} onUnavailable={skipIntro} />}
      {match && <MatchScreen building={match} player={player} link={linkTo(match)} ofTheDay={match.id === featured} onKeepSwiping={keepSwiping} onPortfolio={goPortfolio} onChat={() => openChatWith(match)} onUnavailable={keepSwiping} />}
      {chat && <ChatSheet building={chat} entry={chats[chat.id]} today={dayKey(now())} when={matchedWhen(state, chat.id, now())} onPick={pickReply} onClose={closeChat} onUnavailable={closeChat} />}
    </div>
    </SoundProvider>
    </BackProvider>
  )
}
