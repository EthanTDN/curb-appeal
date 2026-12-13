import { useCallback, useSyncExternalStore } from 'react'
import type { Installer, InstallWay } from './install'

const nothing = () => () => {}

/** How this device can install the game right now; follows the browser's offer as it comes and goes. */
export function useInstallWay(installer: Installer | null): InstallWay {
  const subscribe = useCallback((changed: () => void) => (installer ? installer.subscribe(changed) : nothing()), [installer])
  return useSyncExternalStore(subscribe, () => (installer ? installer.way() : 'none'))
}
