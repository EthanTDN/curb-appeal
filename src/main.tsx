import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/wdth.css'
import '@fontsource-variable/newsreader/index.css'
import './styles.css'
import App from './App'
import { leaderboardLoader } from './api/leaderboard'
import { createSender, sendOnLifecycle } from './api/sender'
import { apiEnabled } from './api/settings'
import { BuildingsLoader } from './components/BuildingsLoader'
import { loadBuildings } from './data/buildings'
import { browserStorage } from './game/storage'
import { registerServiceWorker } from './registerServiceWorker'

const storage = browserStorage()
// Swipes are reported anonymously for the leaderboards (API.md), unless this build has no API.
const sender = apiEnabled() ? createSender({ kv: storage }) : null
const leaderboards = apiEnabled() ? leaderboardLoader() : null
if (sender) sendOnLifecycle(sender)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BuildingsLoader load={loadBuildings}>{(buildings) => <App buildings={buildings} storage={storage} sender={sender} leaderboards={leaderboards} />}</BuildingsLoader>
  </StrictMode>,
)

registerServiceWorker()
