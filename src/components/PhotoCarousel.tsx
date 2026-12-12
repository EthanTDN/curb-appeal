import { useState } from 'react'
import type { Building } from '../data/schema'
import { Facade } from './Facade'

/**
 * The profile's photos. Tap the right half for the next photo and the left half for the
 * previous one, like dating apps. Falls back to the drawn facade when there are no photos.
 */
export function PhotoCarousel({ building }: { building: Building }) {
  // A photo that can't be loaded is dropped; with none left, the illustration stands in.
  const [failed, setFailed] = useState<string[]>([])
  const photos = building.photos.filter((p) => !failed.includes(p.src))
  const [i, setI] = useState(0)
  if (!photos.length) return <Facade building={building} />

  const photo = photos[Math.min(i, photos.length - 1)]
  const many = photos.length > 1
  return (
    <div className="carousel">
      <img src={photo.src} alt={photo.alt} decoding="async" onError={() => setFailed((list) => [...list, photo.src])} />
      {many && (
        <>
          <button type="button" className="carousel-half carousel-prev" data-sound="flip" aria-label="Previous photo"
            disabled={i === 0} onClick={() => setI((n) => Math.max(0, n - 1))} />
          <button type="button" className="carousel-half carousel-next" data-sound="flip" aria-label="Next photo"
            disabled={i === photos.length - 1} onClick={() => setI((n) => Math.min(photos.length - 1, n + 1))} />
          <div className="dots" aria-hidden="true">
            {photos.map((p, n) => <span key={p.src} className={n === i ? 'dot is-on' : 'dot'} />)}
          </div>
          <p className="visually-hidden" aria-live="polite">Photo {i + 1} of {photos.length}</p>
        </>
      )}
    </div>
  )
}
