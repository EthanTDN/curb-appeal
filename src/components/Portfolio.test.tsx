import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import { newState } from '../game/game'
import { Portfolio } from './Portfolio'

const all = raw as Building[]
const b = (id: string, over: Partial<Building>): Building => ({ ...all[0], id, name: `Building ${id}`, ...over })
const buildings = [
  b('a', { rarity: 'common', landUse: 'residential', neighborhood: 'North Park' }),
  b('b', { rarity: 'common', landUse: 'mixed-use', neighborhood: 'North Park' }),
  b('c', { rarity: 'rare', landUse: 'residential', neighborhood: 'Hillcrest' }),
  b('d', { rarity: 'landmark', landUse: 'civic', neighborhood: 'Gaslamp Quarter' }),
]

function show(ids: string[]) {
  const state = { ...newState(new Date('2026-12-12T09:00:00')), matches: ids.map((id, i) => ({ id, at: `2026-12-0${i + 1}T00:00:00Z` })) }
  render(<Portfolio state={state} buildings={buildings} onOpen={() => {}} onBack={() => {}} />)
  return userEvent.setup()
}

const stat = (rarity: string) => within(screen.getByText(rarity, { selector: 'dt' }).parentElement!).getByRole('definition')

describe('portfolio stats', () => {
  it('shows how many of each rarity you have out of all buildings, and land use totals', () => {
    show(['a', 'b', 'c'])
    expect(stat('Common')).toHaveTextContent('2 of 2')
    expect(stat('Rare')).toHaveTextContent('1 of 1')
    expect(stat('Landmark')).toHaveTextContent('0 of 1')
    const uses = screen.getByRole('list', { name: 'By land use' })
    expect(within(uses).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Residential 2', 'Mixed-use 1'])
  })

  it('has no stats or filter with an empty portfolio', () => {
    show([])
    expect(screen.queryByRole('region', { name: 'Portfolio stats' })).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Filter by neighborhood' })).not.toBeInTheDocument()
  })
})

describe('all-time totals', () => {
  it('are written with thousands separators', () => {
    const state = { ...newState(new Date('2026-12-12T09:00:00')), totals: { approved: 310, denied: 1241 } }
    render(<Portfolio state={state} buildings={buildings} onOpen={() => {}} onBack={() => {}} />)
    expect(screen.getByText(/All time: 310 approved, 1,241 denied\./)).toBeInTheDocument()
  })
})

describe('the grid of matches', () => {
  it('is one list, rarest first, with each tile naming its rarity', () => {
    show(['a', 'c', 'b', 'd'])
    const tiles = within(screen.getByRole('heading', { level: 2, name: 'Your matches' }).nextElementSibling as HTMLElement).getAllByRole('button')
    expect(tiles.map((t) => t.querySelector('.tile-name')!.textContent)).toEqual(['Building d', 'Building c', 'Building b', 'Building a'])
    expect(tiles.map((t) => t.querySelector('.rarity')!.textContent)).toEqual(['Landmark', 'Rare', 'Common', 'Common'])
    expect(tiles[0]).toHaveAccessibleName(/Building d/)
    expect(tiles[0]).toHaveAccessibleName(/Landmark/)
  })

  it('names the neighborhood in its heading when filtered', async () => {
    const user = show(['a', 'c'])
    await user.click(screen.getByRole('button', { name: 'Hillcrest 1' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Your matches in Hillcrest' })).toBeInTheDocument()
  })
})

describe('neighborhood filter', () => {
  it('filters the tiles and stats to one neighborhood, and back to all', async () => {
    const user = show(['a', 'b', 'c', 'd'])
    const filter = screen.getByRole('group', { name: 'Filter by neighborhood' })
    expect(within(filter).getAllByRole('button').map((x) => x.textContent)).toEqual(['All 4', 'North Park 2', 'Gaslamp Quarter 1', 'Hillcrest 1'])

    await user.click(within(filter).getByRole('button', { name: 'North Park 2' }))
    expect(within(filter).getByRole('button', { name: 'North Park 2' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /Building a/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Building c/ })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Stats for North Park' })).toBeInTheDocument()
    expect(stat('Common')).toHaveTextContent('2 of 2')
    expect(stat('Rare')).toHaveTextContent('0 of 0')

    await user.click(within(filter).getByRole('button', { name: 'All 4' }))
    expect(screen.getByRole('button', { name: /Building c/ })).toBeInTheDocument()
  })

  it('is hidden when every match is in one neighborhood', () => {
    show(['a', 'b'])
    expect(screen.queryByRole('group', { name: 'Filter by neighborhood' })).not.toBeInTheDocument()
  })
})
