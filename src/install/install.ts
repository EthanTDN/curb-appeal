// Installing the game ("Add to Home Screen"). Chrome and Edge announce that a site can be
// installed with a `beforeinstallprompt` event, which has to be caught when the page loads
// and kept until the player asks for it. Safari on iPhone and iPad has no such event: the
// player uses the Share menu, so they get written steps instead.
import type { KeyValue } from '../game/storage'

/**
 * How this device can install the game:
 * - `prompt`: the browser has offered its install prompt, so a button can open it;
 * - `ios`: an iPhone or iPad, where the player does it from Safari's Share menu;
 * - `installed`: already running from the home screen (or just installed);
 * - `none`: no way to install from here, so nothing is offered.
 */
export type InstallWay = 'prompt' | 'ios' | 'installed' | 'none'

export interface InstallFacts {
  /** Opened from the home screen, or installed a moment ago. */
  standalone: boolean
  /** The browser has offered an install prompt that hasn't been used yet. */
  canPrompt: boolean
  /** An iPhone or iPad. */
  ios: boolean
  /** Shown inside another page (an embedded preview), where installing would install that page. */
  framed: boolean
}

export function installWay({ standalone, canPrompt, ios, framed }: InstallFacts): InstallWay {
  if (standalone) return 'installed'
  if (framed) return 'none'
  if (canPrompt) return 'prompt'
  return ios ? 'ios' : 'none'
}

/** iPhones and iPods say so; an iPad says it is a Mac, but a Mac has no touch screen. */
export function isIos(userAgent: string, maxTouchPoints = 0): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
}

export interface Installer {
  way(): InstallWay
  /** Opens the browser's install prompt. True when the player said yes. */
  prompt(): Promise<boolean>
  /** Calls back whenever `way()` may have changed. Returns how to stop listening. */
  subscribe(changed: () => void): () => void
}

interface PromptEvent extends Event {
  prompt(): Promise<unknown>
  userChoice?: Promise<{ outcome: string }>
}

/** Listens for the browser's offer from the moment it is created, so create it as the page loads. */
export function browserInstaller(win: Window = window): Installer {
  let offer: PromptEvent | null = null
  let installed = false
  const listeners = new Set<() => void>()
  const tell = () => listeners.forEach((fn) => fn())

  win.addEventListener('beforeinstallprompt', (e) => {
    // Without this, Chrome on Android slides its own banner over the tab bar mid-swipe.
    e.preventDefault()
    offer = e as PromptEvent
    tell()
  })
  win.addEventListener('appinstalled', () => {
    offer = null
    installed = true
    tell()
  })

  const standalone = () => {
    if (installed) return true
    try {
      return win.matchMedia?.('(display-mode: standalone)').matches === true || (win.navigator as { standalone?: boolean }).standalone === true
    } catch {
      return false
    }
  }
  const framed = () => {
    try {
      return win.self !== win.top
    } catch {
      return true // a frame that may not even look at its parent
    }
  }

  return {
    way: () => installWay({ standalone: standalone(), canPrompt: offer !== null, ios: isIos(win.navigator.userAgent, win.navigator.maxTouchPoints), framed: framed() }),
    async prompt() {
      const e = offer
      if (!e) return false
      offer = null // the browser lets an offer be used once
      try {
        await e.prompt()
        const yes = (await e.userChoice)?.outcome === 'accepted'
        if (yes) installed = true
        return yes
      } catch {
        return false
      } finally {
        tell()
      }
    },
    subscribe(changed) {
      listeners.add(changed)
      return () => void listeners.delete(changed)
    },
  }
}

/** Set once the player hides the tip on the end-of-day screen; the You page still offers it. */
export const INSTALL_TIP_KEY = 'curb-appeal:install-tip'
export const tipHidden = (kv: KeyValue): boolean => kv.get(INSTALL_TIP_KEY) === 'hidden'
export const hideTip = (kv: KeyValue): void => kv.set(INSTALL_TIP_KEY, 'hidden')
