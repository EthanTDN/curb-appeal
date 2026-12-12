import type { InstallWay } from '../install/install'

/** What the screens need to offer installing: how, and what the Install button does. */
export interface InstallOffer {
  way: InstallWay
  onInstall: () => void
  /** The player installed it a moment ago, from this page. */
  justInstalled?: boolean
}

/** Safari's Share button, so the written steps show what to look for. */
function ShareIcon() {
  return (
    <svg className="share-glyph" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 15V3.5M7.5 7.5 12 3l4.5 4.5" />
      <path d="M8 10.5H6.5A1.5 1.5 0 0 0 5 12v7.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V12a1.5 1.5 0 0 0-1.5-1.5H16" />
    </svg>
  )
}

const IosSteps = () => <>In Safari, tap <ShareIcon /> Share, then “Add to Home Screen”.</>

/** A row for the You page's settings. Shows nothing where the game can't be installed. */
export function InstallRow({ way, onInstall, justInstalled = false }: InstallOffer) {
  if (justInstalled) return <p className="you-note" role="status">Installed. Look for Curb Appeal on your home screen.</p>
  if (way !== 'prompt' && way !== 'ios') return null
  return (
    <div className="setting-row">
      <span>
        Install Curb Appeal
        <small>{way === 'prompt' ? 'One tap from your home screen, and it works offline.' : <IosSteps />}</small>
      </span>
      {way === 'prompt' && <button type="button" className="btn btn-small" onClick={onInstall}>Install</button>}
    </div>
  )
}

/** One line for the end-of-day screens, which the player can hide for good. */
export function InstallTip({ way, onInstall, onHide }: InstallOffer & { onHide: () => void }) {
  if (way !== 'prompt' && way !== 'ios') return null
  return (
    <aside className="install-tip" aria-label="Install Curb Appeal">
      <p>
        <strong>Back tomorrow?</strong>{' '}
        {way === 'prompt' ? 'Install Curb Appeal and it’s one tap from your home screen.' : <>Put Curb Appeal on your home screen. <IosSteps /></>}
      </p>
      {way === 'prompt' && <button type="button" className="btn btn-small" onClick={onInstall}>Install</button>}
      <button type="button" className="install-tip-hide" onClick={onHide} aria-label="Hide this tip">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </aside>
  )
}
