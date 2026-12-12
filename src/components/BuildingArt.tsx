import { useEffect, useState } from 'react'
import type { Building } from '../data/schema'
import { Facade } from './Facade'

/** How long a photo may take before the illustration stands in for it. */
export const PHOTO_PATIENCE_MS = 250

/**
 * A building's picture: its first photo, or the drawn illustration when it has no photo or the
 * photo can't be loaded (a wrong address, or offline before the photo was ever seen). On a slow
 * connection the illustration stands in until the photo arrives, so the picture is never an
 * empty box; a photo that arrives quickly never shows the illustration first, so nothing flickers.
 */
export function BuildingArt({ building, className, decorative = false, lazy = false, keepDrawing = false }: {
  building: Building
  className?: string
  /** The building's name is right beside the picture, so the photo needs no description of its own. */
  decorative?: boolean
  /** Wait to fetch the photo until it is near the screen: for long lists. */
  lazy?: boolean
  /** Also keep the illustration in the page, hidden, for the share image to draw from. */
  keepDrawing?: boolean
}) {
  const photo = building.photos[0]
  const [failed, setFailed] = useState<string | null>(null)
  const [loaded, setLoaded] = useState<string | null>(null)
  const [slow, setSlow] = useState<string | null>(null)
  const src = photo?.src
  // Photos in long lists wait until they are near the screen, so their wait isn't timed.
  useEffect(() => {
    if (!src || lazy) return
    const timer = window.setTimeout(() => setSlow(src), PHOTO_PATIENCE_MS)
    return () => window.clearTimeout(timer)
  }, [src, lazy])
  if (!photo || failed === photo.src) return <Facade building={building} className={className} />
  const standIn = slow === photo.src && loaded !== photo.src
  return (
    <>
      {standIn && <Facade building={building} className={className} />}
      <img
        className={className}
        // Still in the page, so it keeps loading; an inline style, because the stylesheet sets `display` on pictures.
        style={standIn ? { display: 'none' } : undefined}
        src={photo.src}
        alt={decorative ? '' : photo.alt}
        draggable={false}
        decoding="async"
        loading={lazy ? 'lazy' : undefined}
        onLoad={() => setLoaded(photo.src)}
        onError={() => setFailed(photo.src)}
      />
      {keepDrawing && !standIn && <span hidden><Facade building={building} /></span>}
    </>
  )
}
