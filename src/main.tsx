import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/wdth.css'
import '@fontsource-variable/newsreader/index.css'
import './styles.css'
import App from './App'
import { BuildingsLoader } from './components/BuildingsLoader'
import { loadBuildings } from './data/buildings'
import { registerServiceWorker } from './registerServiceWorker'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BuildingsLoader load={loadBuildings}>{(buildings) => <App buildings={buildings} />}</BuildingsLoader>
  </StrictMode>,
)

registerServiceWorker()
