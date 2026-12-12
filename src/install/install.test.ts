import { describe, expect, it, vi } from 'vitest'
import { memoryStorage } from '../game/storage'
import { INSTALL_TIP_KEY, browserInstaller, hideTip, installWay, isIos, tipHidden } from './install'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'

describe('how a device can install the game', () => {
  const facts = { standalone: false, canPrompt: false, ios: false, framed: false }

  it('offers the browser prompt when the browser has offered one', () => {
    expect(installWay({ ...facts, canPrompt: true })).toBe('prompt')
  })

  it('gives an iPhone the written steps', () => {
    expect(installWay({ ...facts, ios: true })).toBe('ios')
  })

  it('offers nothing where there is no way to install', () => {
    expect(installWay(facts)).toBe('none')
  })

  it('offers nothing once the game runs from the home screen', () => {
    expect(installWay({ ...facts, standalone: true, canPrompt: true, ios: true })).toBe('installed')
  })

  it('offers nothing inside another page, where installing would install that page', () => {
    expect(installWay({ ...facts, framed: true, canPrompt: true })).toBe('none')
    expect(installWay({ ...facts, framed: true, ios: true })).toBe('none')
  })
})

describe('telling an iPhone or iPad from everything else', () => {
  it('knows an iPhone', () => {
    expect(isIos(IPHONE, 5)).toBe(true)
  })

  it('knows an iPad, which says it is a Mac but has a touch screen', () => {
    expect(isIos(IPAD, 5)).toBe(true)
    expect(isIos(IPAD, 0)).toBe(false)
  })

  it('does not take Android for one', () => {
    expect(isIos(ANDROID, 5)).toBe(false)
  })
})

describe('the installer in a browser', () => {
  function fakeWindow(opts: { userAgent?: string; touch?: number; standalone?: boolean; iosStandalone?: boolean; framed?: boolean; noTopAccess?: boolean } = {}) {
    const win = new EventTarget() as EventTarget & Record<string, unknown>
    win.navigator = { userAgent: opts.userAgent ?? ANDROID, maxTouchPoints: opts.touch ?? 5, standalone: opts.iosStandalone }
    win.matchMedia = () => ({ matches: opts.standalone ?? false })
    win.self = win
    if (opts.noTopAccess) Object.defineProperty(win, 'top', { get: () => { throw new Error('SecurityError') } })
    else win.top = opts.framed ? {} : win
    return win as unknown as Window
  }
  /** The browser's offer to install, answered as the player would. */
  function offer(outcome: 'accepted' | 'dismissed' = 'accepted') {
    const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
    e.prompt = vi.fn(async () => {})
    e.userChoice = Promise.resolve({ outcome })
    return e
  }

  it('has nothing to offer until the browser offers', () => {
    const win = fakeWindow()
    const installer = browserInstaller(win)
    expect(installer.way()).toBe('none')
    const e = offer()
    win.dispatchEvent(e)
    expect(installer.way()).toBe('prompt')
    // The browser's own banner is held back; the game shows the offer where it fits.
    expect(e.defaultPrevented).toBe(true)
  })

  it('opens the prompt when asked, and counts as installed once the player says yes', async () => {
    const win = fakeWindow()
    const installer = browserInstaller(win)
    const changed = vi.fn()
    installer.subscribe(changed)
    const e = offer('accepted')
    win.dispatchEvent(e)
    expect(changed).toHaveBeenCalledTimes(1)
    await expect(installer.prompt()).resolves.toBe(true)
    expect(e.prompt).toHaveBeenCalledTimes(1)
    expect(installer.way()).toBe('installed')
    expect(changed).toHaveBeenCalledTimes(2)
  })

  it('stops offering after the player says no, since the browser lets an offer be used once', async () => {
    const win = fakeWindow()
    const installer = browserInstaller(win)
    const e = offer('dismissed')
    win.dispatchEvent(e)
    await expect(installer.prompt()).resolves.toBe(false)
    expect(installer.way()).toBe('none')
    await expect(installer.prompt()).resolves.toBe(false)
    expect(e.prompt).toHaveBeenCalledTimes(1)
  })

  it('does not break when the prompt itself fails', async () => {
    const win = fakeWindow()
    const installer = browserInstaller(win)
    const e = offer()
    e.prompt = vi.fn(async () => { throw new Error('not allowed') })
    win.dispatchEvent(e)
    await expect(installer.prompt()).resolves.toBe(false)
    expect(installer.way()).toBe('none')
  })

  it('notices an install made from the browser menu', () => {
    const win = fakeWindow()
    const installer = browserInstaller(win)
    win.dispatchEvent(offer())
    win.dispatchEvent(new Event('appinstalled'))
    expect(installer.way()).toBe('installed')
  })

  it('stops calling back once unsubscribed', () => {
    const win = fakeWindow()
    const installer = browserInstaller(win)
    const changed = vi.fn()
    installer.subscribe(changed)()
    win.dispatchEvent(offer())
    expect(changed).not.toHaveBeenCalled()
  })

  it('gives an iPhone the steps, and nothing once it runs from the home screen', () => {
    expect(browserInstaller(fakeWindow({ userAgent: IPHONE })).way()).toBe('ios')
    expect(browserInstaller(fakeWindow({ userAgent: IPHONE, iosStandalone: true })).way()).toBe('installed')
    expect(browserInstaller(fakeWindow({ userAgent: ANDROID, standalone: true })).way()).toBe('installed')
  })

  it('offers nothing inside a frame, even one that may not look at its parent', () => {
    expect(browserInstaller(fakeWindow({ userAgent: IPHONE, framed: true })).way()).toBe('none')
    expect(browserInstaller(fakeWindow({ userAgent: IPHONE, noTopAccess: true })).way()).toBe('none')
  })
})

describe('hiding the tip on the end-of-day screen', () => {
  it('is remembered on the device', () => {
    const kv = memoryStorage()
    expect(tipHidden(kv)).toBe(false)
    hideTip(kv)
    expect(tipHidden(kv)).toBe(true)
    expect(kv.get(INSTALL_TIP_KEY)).toBe('hidden')
  })
})
