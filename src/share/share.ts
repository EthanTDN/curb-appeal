import type { Building } from '../data/schema'

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled' | 'failed'

export function shareText(b: Building): string {
  return `I matched with ${b.name} on Curb Appeal`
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

/** "I matched with ___" */
export function shareMatch(b: Building, makeImage: () => Promise<Blob>): Promise<ShareOutcome> {
  return shareImage({ fileName: fileName(b), text: shareText(b) }, makeImage)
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
