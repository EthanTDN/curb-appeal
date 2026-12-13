import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './fonts.css'
import './styles.css'
import App, { preloadIntro } from './App'
import type { LoadLeaderboard } from './api/leaderboard'
import { createSender, sendOnLifecycle } from './api/sender'
import { apiEnabled } from './api/settings'
import { createSync } from './api/sync'
import type { LoadTeamStats } from './api/team'
import { SIGNED_IN_HINT, firebaseAuthService, firebaseSettings } from './auth/auth'
import { browserBackStack } from './back/backStack'
import { BuildingsLoader } from './components/BuildingsLoader'
import { ErrorBoundary } from './components/ErrorBoundary'
import { loadBuildings } from './data/buildings'
import { browserStorage, shouldShowIntro } from './game/storage'
import { browserInstaller } from './install/install'
import { registerServiceWorker } from './registerServiceWorker'
import { createSoundPlayer } from './sound/player'
import { retryImport } from './retryImport'

const storage = browserStorage()
if (shouldShowIntro(storage)) void preloadIntro()
const settings = firebaseSettings()
const auth = settings ? firebaseAuthService(settings) : null
// The sign-in token for API calls. Firebase is only loaded for it on a device that is signed in.
const getToken = async () => (auth && storage.get(SIGNED_IN_HINT) === '1' ? auth.getToken() : null)
// Swipes are reported for the leaderboards (API.md), unless this build has no API: by device,
// or by account for a signed-in player.
const sender = apiEnabled() ? createSender({ kv: storage, getToken }) : null
// The code that fetches leaderboards and team stats loads the first time one is asked for.
const leaderboardCode = retryImport(() => import('./api/leaderboard'))
const teamCode = retryImport(() => import('./api/team'))
const leaderboards: LoadLeaderboard | null = apiEnabled()
  ? (period, which) => leaderboardCode().then((m) => m.leaderboardLoader()(period, which))
  : null
const teamStats: LoadTeamStats | null = apiEnabled() && auth
  ? (period, which) => teamCode().then((m) => m.teamStatsLoader(getToken)(period, which))
  : null
const progressSync = apiEnabled() && auth ? createSync({ kv: storage, getToken }) : null
if (sender) sendOnLifecycle(sender)
const sound = createSoundPlayer({ kv: storage })
// Created now, not when it is first shown: the browser's offer to install arrives soon after the page loads.
const installer = browserInstaller()
const backStack = browserBackStack()

// index.html draws a first screen whose "Loading" line fades in after half a second. If that
// has happened by now, the game's own loading screen must not fade it in again.
const waited = performance.now() > 700

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <BuildingsLoader load={loadBuildings} waited={waited}>{(buildings) => <App buildings={buildings} storage={storage} auth={auth} sender={sender} leaderboards={leaderboards} teamStats={teamStats} progressSync={progressSync} sound={sound} installer={installer} sharePages={apiEnabled()} backStack={backStack} />}</BuildingsLoader>
    </ErrorBoundary>
  </StrictMode>,
)

registerServiceWorker()
