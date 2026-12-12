import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import { PhotoCarousel } from './PhotoCarousel'

const base = raw[0] as Building
const photo = (n: number) => ({ src: `photos/p${n}.jpg`, alt: `Photo number ${n}`, credit: 'Test' })

describe('PhotoCarousel', () => {
  it('draws the facade when there are no photos', () => {
    render(<PhotoCarousel building={{ ...base, photos: [] }} />)
    expect(screen.getByRole('img', { name: /Illustration of/ })).toBeInTheDocument()
  })

  it('shows a single photo with no controls', () => {
    render(<PhotoCarousel building={{ ...base, photos: [photo(1)] }} />)
    expect(screen.getByRole('img', { name: 'Photo number 1' })).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('moves through three photos by tapping each half', async () => {
    const user = userEvent.setup()
    render(<PhotoCarousel building={{ ...base, photos: [photo(1), photo(2), photo(3)] }} />)
    const next = screen.getByRole('button', { name: 'Next photo' })
    const prev = screen.getByRole('button', { name: 'Previous photo' })
    expect(prev).toBeDisabled()
    expect(screen.getByText('Photo 1 of 3')).toBeInTheDocument()

    await user.click(next)
    expect(screen.getByRole('img', { name: 'Photo number 2' })).toBeInTheDocument()
    await user.click(next)
    expect(screen.getByRole('img', { name: 'Photo number 3' })).toBeInTheDocument()
    expect(next).toBeDisabled()
    expect(screen.getByText('Photo 3 of 3')).toBeInTheDocument()

    await user.click(prev)
    expect(screen.getByRole('img', { name: 'Photo number 2' })).toBeInTheDocument()
    expect(document.querySelectorAll('.dot.is-on')).toHaveLength(1)
  })

  it('drops a photo that cannot be loaded and shows the next one', () => {
    render(<PhotoCarousel building={{ ...base, photos: [photo(1), photo(2)] }} />)
    fireEvent.error(screen.getByRole('img', { name: 'Photo number 1' }))
    expect(screen.getByRole('img', { name: 'Photo number 2' })).toBeInTheDocument()
    // One photo left: no controls.
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('draws the facade when no photo can be loaded', () => {
    render(<PhotoCarousel building={{ ...base, photos: [photo(1)] }} />)
    fireEvent.error(screen.getByRole('img', { name: 'Photo number 1' }))
    expect(screen.getByRole('img', { name: /Illustration of/ })).toBeInTheDocument()
  })
})
