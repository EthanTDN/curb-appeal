import { useState } from 'react'
import type { Building } from '../data/schema'
import { Facade } from './Facade'

/**
 * A building's picture: its first photo, or the drawn illustration when it has no photo or the
 * photo can't be loaded (a wrong address, or offline before the photo was ever seen).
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
  if (!photo || failed === photo.src) return <Facade building={building} className={className} />
  return (
    <>
      <img
        className={className}
        src={photo.src}
        alt={decorative ? '' : photo.alt}
        draggable={false}
        decoding="async"
        loading={lazy ? 'lazy' : undefined}
        onError={() => setFailed(photo.src)}
      />
      {keepDrawing && <span hidden><Facade building={building} /></span>}
    </>
  )
}
