import type { Building } from '../data/schema'

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled' | 'failed'

export function shareText(b: Building): string {
  return `I matched with ${b.name} on Curb Appeal`
}

export function fileName(b: Building): string {
  return `curb-appeal-${b.id}.png`
}

/**
 * Shares the image with the phone's share sheet (Discord, Messages, ...). Where that isn't
 * supported, e.g. most desktop browsers, downloads the image instead.
 */
export async function shareMatch(b: Building, makeImage: () => Promise<Blob>): Promise<ShareOutcome> {
  let blob: Blob
  try {
    blob = await makeImage()
  } catch {
    return 'failed'
  }
  const file = new File([blob], fileName(b), { type: 'image/png' })
  const data: ShareData = { files: [file], title: 'Curb Appeal', text: shareText(b) }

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
    a.download = fileName(b)
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    return 'downloaded'
  } catch {
    return 'failed'
  }
}

export const OUTCOME_MESSAGE: Record<ShareOutcome, string> = {
  shared: 'Shared',
  downloaded: 'Image saved. Post it in Discord!',
  cancelled: '',
  failed: "Couldn't create the image on this device.",
}
