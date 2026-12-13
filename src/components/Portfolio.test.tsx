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

describe("today's matches", () => {
  const at = (id: string, when: string) => ({ id, at: when })
  function showAt(now: string, matches: { id: string; at: string }[], seen?: Set<string>) {
    const clock = new Date(now)
    render(<Portfolio state={{ ...newState(clock), matches }} buildings={buildings} onOpen={() => {}} onBack={() => {}} seen={seen} now={() => clock} />)
  }
  const tagged = () => [...document.querySelectorAll('.tile')].filter((t) => t.querySelector('.tile-new')).map((t) => t.querySelector('.tile-name')!.textContent)

  it('wear a "New" tag, and older ones do not', () => {
    showAt('2026-12-12T21:00:00', [at('a', '2026-12-11T23:50:00'), at('c', '2026-12-12T00:05:00'), at('d', '2026-12-12T20:59:00')])
    expect(tagged().sort()).toEqual(['Building c', 'Building d'])
    // The tag is part of what a screen reader hears for the tile.
    expect(screen.getByRole('button', { name: /New.*Building d/ })).toBeInTheDocument()
  })

  it('lose the tag once their profile has been opened', () => {
    showAt('2026-12-12T21:00:00', [at('c', '2026-12-12T00:05:00'), at('d', '2026-12-12T20:59:00')], new Set(['d']))
    expect(tagged()).toEqual(['Building c'])
  })

  it('lose the tag when the day rolls over', () => {
    showAt('2026-12-13T00:01:00', [at('c', '2026-12-12T00:05:00'), at('d', '2026-12-12T23:59:00')])
    expect(tagged()).toEqual([])
  })

  it('stay in rarest-first order, tag or no tag', () => {
    showAt('2026-12-12T21:00:00', [at('a', '2026-12-12T10:00:00'), at('d', '2026-12-01T10:00:00'), at('c', '2026-12-02T10:00:00')])
    expect([...document.querySelectorAll('.tile-name')].map((n) => n.textContent)).toEqual(['Building d', 'Building c', 'Building a'])
    expect(tagged()).toEqual(['Building a'])
  })
})

describe('finding a neighborhood among many', () => {
  // 30 neighborhoods: 'Hood 01' has the most matches (3), 'Hood 02' has 2, the rest one each.
  const hood = (i: number) => `Hood ${String(i).padStart(2, '0')}`
  const many = [
    ...Array.from({ length: 30 }, (_, i) => b(`m${i + 1}`, { neighborhood: hood(i + 1) })),
    b('x1', { neighborhood: hood(1) }),
    b('x2', { neighborhood: hood(1) }),
    b('x3', { neighborhood: hood(2) }),
  ]
  function showMany() {
    const state = { ...newState(new Date('2026-12-12T09:00:00')), matches: many.map((x) => ({ id: x.id, at: '2026-12-01T00:00:00Z' })) }
    render(<Portfolio state={state} buildings={many} onOpen={() => {}} onBack={() => {}} />)
    return userEvent.setup()
  }
  const row = () => within(screen.getByRole('group', { name: 'Filter by neighborhood' })).getAllByRole('button').map((x) => x.textContent)

  it('keeps the row short: the biggest neighborhoods, then "More" with how many are behind it', () => {
    showMany()
    expect(row()).toEqual(['All 33', 'Hood 01 3', 'Hood 02 2', 'Hood 03 1', 'Hood 04 1', 'Hood 05 1', 'Hood 06 1', 'Hood 07 1', 'More 23'])
  })

  it('lists every neighborhood A to Z behind "More", and picking one filters like a chip', async () => {
    const user = showMany()
    await user.click(screen.getByRole('button', { name: 'More 23' }))
    const sheet = screen.getByRole('dialog', { name: 'Choose a neighborhood' })
    const picks = within(sheet).getAllByRole('button').filter((x) => x.classList.contains('hood-pick')).map((x) => x.textContent)
    expect(picks).toEqual(['All neighborhoods 33', 'Hood 01 3', 'Hood 02 2', ...Array.from({ length: 28 }, (_, i) => `${hood(i + 3)} 1`)])
    expect(within(sheet).getByRole('button', { name: 'All neighborhoods 33' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(within(sheet).getByRole('button', { name: 'Hood 22 1' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Your matches in Hood 22' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Stats for Hood 22' })).toBeInTheDocument()
    expect(document.querySelectorAll('.tile')).toHaveLength(1)
    // The row now shows it as chosen, in the last place before "More".
    expect(row()).toEqual(['All 33', 'Hood 01 3', 'Hood 02 2', 'Hood 03 1', 'Hood 04 1', 'Hood 05 1', 'Hood 06 1', 'Hood 22 1', 'More 23'])
    expect(screen.getByRole('button', { name: 'Hood 22 1' })).toHaveAttribute('aria-pressed', 'true')

    // And back to everything from the sheet.
    await user.click(screen.getByRole('button', { name: 'More 23' }))
    await user.click(screen.getByRole('button', { name: 'All neighborhoods 33' }))
    expect(document.querySelectorAll('.tile')).toHaveLength(33)
  })

  it('closes without changing anything on Escape or the Close button', async () => {
    const user = showMany()
    await user.click(screen.getByRole('button', { name: 'More 23' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'More 23' }))
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.querySelectorAll('.tile')).toHaveLength(33)
  })

  it('has no "More" while every neighborhood fits the row', () => {
    show(['a', 'c', 'd'])
    expect(screen.queryByRole('button', { name: /^More/ })).not.toBeInTheDocument()
  })
})

describe('new messages', () => {
  it('marks the tiles of matches whose first message is waiting', () => {
    const state = { ...newState(new Date('2026-12-12T09:00:00')), matches: [{ id: 'a', at: '2026-12-01T00:00:00Z' }, { id: 'c', at: '2026-12-02T00:00:00Z' }] }
    render(<Portfolio state={state} buildings={buildings} onOpen={() => {}} onBack={() => {}} unread={new Set(['c'])} />)
    expect(screen.getByRole('button', { name: /Building c/ })).toHaveTextContent('New message')
    expect(screen.getByRole('button', { name: /Building a/ })).not.toHaveTextContent('New message')
  })
})
