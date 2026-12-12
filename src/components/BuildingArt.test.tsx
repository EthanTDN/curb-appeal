import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import { BuildingArt, PHOTO_PATIENCE_MS } from './BuildingArt'
import { MatchScreen } from './MatchScreen'
import { Portfolio } from './Portfolio'
import { newState } from '../game/game'

const drawn = raw[0] as Building
const photographed: Building = { ...drawn, photos: [{ src: 'photos/tower.jpg', alt: 'Six-story building on a corner', credit: 'Test' }] }

describe('BuildingArt', () => {
  it('draws the illustration for a building with no photo', () => {
    render(<BuildingArt building={drawn} />)
    expect(screen.getByRole('img', { name: /^Illustration of Jacaranda Flats/ })).toBeInTheDocument()
  })

  it('shows the first photo, described, when there is one', () => {
    render(<BuildingArt building={photographed} className="tile-art" />)
    const img = screen.getByRole('img', { name: 'Six-story building on a corner' })
    expect(img).toHaveAttribute('src', 'photos/tower.jpg')
    expect(img).toHaveClass('tile-art')
    expect(screen.queryByRole('img', { name: /^Illustration/ })).not.toBeInTheDocument()
  })

  it('falls back to the illustration when the photo cannot be loaded', () => {
    const { container } = render(<BuildingArt building={photographed} className="tile-art" />)
    fireEvent.error(container.querySelector('img')!)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByRole('img', { name: /^Illustration of Jacaranda Flats/ })).toHaveClass('tile-art')
  })

  it('leaves the description off where the name is right beside it', () => {
    const { container } = render(<BuildingArt building={photographed} decorative />)
    expect(container.querySelector('img')).toHaveAttribute('alt', '')
  })

  it('only fetches a photo in a long list when it is near the screen', () => {
    const { container, rerender } = render(<BuildingArt building={photographed} lazy />)
    expect(container.querySelector('img')).toHaveAttribute('loading', 'lazy')
    rerender(<BuildingArt building={photographed} />)
    expect(container.querySelector('img')).not.toHaveAttribute('loading')
  })

  it('can keep the illustration in the page, hidden, for share images', () => {
    const { container } = render(<BuildingArt building={photographed} keepDrawing />)
    expect(container.querySelector('img')).toBeInTheDocument()
    expect(container.querySelector('span[hidden] svg')).toBeInTheDocument()
    // Hidden from everyone: the photo is the picture.
    expect(screen.getAllByRole('img')).toHaveLength(1)
  })
})

describe('a photo on a slow connection', () => {
  afterEach(() => vi.useRealTimers())
  const illustration = () => screen.queryByRole('img', { name: /^Illustration of Jacaranda Flats/ })
  const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

  it('lets the illustration stand in once the photo has taken a while, then shows the photo', () => {
    vi.useFakeTimers()
    const { container } = render(<BuildingArt building={photographed} className="tile-art" />)
    const img = container.querySelector('img')!
    wait(PHOTO_PATIENCE_MS - 1)
    expect(illustration()).not.toBeInTheDocument()
    wait(1)
    // The illustration takes the photo's place; the photo stays in the page, unseen, still loading.
    expect(illustration()).toHaveClass('tile-art')
    expect(container.querySelector('img')).toBe(img)
    expect(img).not.toBeVisible()
    fireEvent.load(img)
    expect(illustration()).not.toBeInTheDocument()
    expect(img).toBeVisible()
  })

  it('never shows the illustration first when the photo is quick', () => {
    vi.useFakeTimers()
    const { container } = render(<BuildingArt building={photographed} />)
    wait(40)
    fireEvent.load(container.querySelector('img')!)
    wait(PHOTO_PATIENCE_MS * 4)
    expect(illustration()).not.toBeInTheDocument()
    expect(container.querySelector('img')).toBeVisible()
  })

  it('keeps the illustration when a slow photo fails in the end', () => {
    vi.useFakeTimers()
    const { container } = render(<BuildingArt building={photographed} />)
    wait(PHOTO_PATIENCE_MS)
    fireEvent.error(container.querySelector('img')!)
    expect(container.querySelector('img')).toBeNull()
    expect(illustration()).toBeInTheDocument()
  })

  it("does not time a photo in a long list, which waits until it is near the screen", () => {
    vi.useFakeTimers()
    const { container } = render(<BuildingArt building={photographed} lazy />)
    wait(PHOTO_PATIENCE_MS * 4)
    expect(illustration()).not.toBeInTheDocument()
    expect(container.querySelector('img')).toBeVisible()
  })
})

describe('photos around the game', () => {
  it('shows the photo on a portfolio tile', () => {
    const state = { ...newState(new Date('2026-12-12T09:00:00')), matches: [{ id: photographed.id, at: '2026-12-01T00:00:00Z' }] }
    render(<Portfolio state={state} buildings={[photographed]} onOpen={() => {}} onBack={() => {}} />)
    expect(screen.getByRole('button', { name: /Jacaranda Flats/ }).querySelector('img')).toHaveAttribute('src', 'photos/tower.jpg')
  })

  it('shows the photo on the match screen, and keeps the drawing there, hidden, for the share image', () => {
    render(<MatchScreen building={photographed} onKeepSwiping={() => {}} onPortfolio={() => {}} />)
    const art = document.querySelector('.match-art')!
    expect(art.querySelector('img')).toHaveAttribute('src', 'photos/tower.jpg')
    // The share image is drawn from the first <svg> in the art (MatchScreen's onShare).
    expect(art.querySelector('svg')?.closest('[hidden]')).not.toBeNull()
  })
})
