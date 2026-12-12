import type { Building } from '../data/schema'

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled' | 'failed'

/**
 * What goes with a shared match image; `link` opens the building's profile. A match with the
 * building of the day says so.
 */
export function shareText(b: Building, link?: string, ofTheDay = false): string {
  const who = ofTheDay ? `today's building of the day, ${b.name},` : b.name
  return `I matched with ${who} on Curb Appeal${link ? `\n${link}` : ''}`
}

export function fileName(b: Building): string {
  return `curb-appeal-${b.id}.png`
}

/**
 * Shares an image with the phone's share sheet (Discord, Messages, ...). Where that isn't
 * supported, e.g. most desktop browsers, downloads the image instead.
 */
export async function shareImage(
  what: { fileName: string; text: string },
  makeImage: () => Promise<Blob>,
): Promise<ShareOutcome> {
  let blob: Blob
  try {
    blob = await makeImage()
  } catch {
    return 'failed'
  }
  const file = new File([blob], what.fileName, { type: 'image/png' })
  const data: ShareData = { files: [file], title: 'Curb Appeal', text: what.text }

  if (typeof navigator.canShare === 'function' && navigator.canShare(data) && typeof navigator.share === 'function') {
    try {
      await navigator.share(data)
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled'
      // fall through to download
    }
  }
  try {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = what.fileName
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    return 'downloaded'
  } catch {
    return 'failed'
  }
}

/** "I matched with ___", with a link that opens the building. */
export function shareMatch(b: Building, makeImage: () => Promise<Blob>, link?: string, ofTheDay = false): Promise<ShareOutcome> {
  return shareImage({ fileName: fileName(b), text: shareText(b, link, ofTheDay) }, makeImage)
}

export type LinkOutcome = 'shared' | 'copied' | 'cancelled' | 'failed'

/** True on phones and tablets, where the share sheet is the natural way to pass a link on. */
const onTouchDevice = () => typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches

/**
 * Passes on a link to a building. On a phone that's the share sheet; on a computer, where
 * people paste into Discord, the link is copied instead.
 */
export function shareLink(b: Building, link: string, useSheet: boolean = onTouchDevice()): Promise<LinkOutcome> {
  return passOn(`${b.name} on Curb Appeal`, link, useSheet)
}

export const GAME_SHARE_TEXT = 'Curb Appeal: swipe right on San Diego’s buildings.'

/** Passes on the game itself. The link is its plain address: nothing about a building or the player. */
export function shareGame(link: string, useSheet: boolean = onTouchDevice()): Promise<LinkOutcome> {
  return passOn(GAME_SHARE_TEXT, link, useSheet)
}

async function passOn(text: string, link: string, useSheet: boolean): Promise<LinkOutcome> {
  if (useSheet && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: 'Curb Appeal', text, url: link })
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled'
      // fall through to copying
    }
  }
  try {
    await navigator.clipboard.writeText(link)
    return 'copied'
  } catch {
    return 'failed'
  }
}

export const LINK_MESSAGE: Record<LinkOutcome, string> = {
  shared: 'Shared',
  copied: 'Link copied. Paste it in Discord!',
  cancelled: '',
  failed: "Couldn't copy the link on this device.",
}

/** The leaderboard's number one: "This week's most approved on Curb Appeal: ___". */
export function shareTop(b: Building, heading: string, makeImage: () => Promise<Blob>, link?: string): Promise<ShareOutcome> {
  return shareImage({ fileName: `curb-appeal-top-${b.id}.png`, text: `${heading} on Curb Appeal: ${b.name}${link ? `\n${link}` : ''}` }, makeImage)
}

/** "30 days in a row on Curb Appeal: a whole month.", with the game's address. */
export function streakShareText(days: number, words: string, link?: string): string {
  return `${days} days in a row on Curb Appeal: ${words}.${link ? `\n${link}` : ''}`
}

/** A streak milestone. Only the day count and the milestone's words: nothing else about the player. */
export function shareStreak(days: number, words: string, makeImage: () => Promise<Blob>, link?: string): Promise<ShareOutcome> {
  return shareImage({ fileName: `curb-appeal-streak-${days}.png`, text: streakShareText(days, words, link) }, makeImage)
}

export const PROFILE_FILE_NAME = 'curb-appeal-profile.png'
export const PROFILE_SHARE_TEXT = 'My dating profile on Curb Appeal. Which San Diego buildings would swipe right?'

/** The player's own dating profile. */
export function shareProfile(makeImage: () => Promise<Blob>): Promise<ShareOutcome> {
  return shareImage({ fileName: PROFILE_FILE_NAME, text: PROFILE_SHARE_TEXT }, makeImage)
}

export const OUTCOME_MESSAGE: Record<ShareOutcome, string> = {
  shared: 'Shared',
  downloaded: 'Image saved. Post it in Discord!',
  cancelled: '',
  failed: "Couldn't create the image on this device.",
}
