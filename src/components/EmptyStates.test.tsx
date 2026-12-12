import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import { DayOver } from './EmptyStates'

const buildings = raw as Building[]
const now = () => new Date('2026-12-12T20:00:00')

function dayOver(streak: number, share = vi.fn().mockResolvedValue('shared')) {
  render(
    <DayOver
      reason="out-of-approvals"
      approvalsLeft={0}
      now={now}
      onPortfolio={() => {}}
      summary={{ approved: 10, denied: 0, matched: [] }}
      buildings={buildings}
      streak={streak}
      onOpen={() => {}}
      link="https://curb-appeal.buildsd.org/"
      share={share}
    />,
  )
  return share
}

describe('end of the day, on a streak', () => {
  it('offers to share a milestone, and passes on only the day count, its words and the game', async () => {
    const share = dayOver(30)
    expect(screen.getByText('30 days in a row: a whole month.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Share your 30-day streak' }))
    expect(share).toHaveBeenCalledWith(30, 'a whole month', expect.any(Function), 'https://curb-appeal.buildsd.org/')
    expect(await screen.findByText('Shared')).toBeInTheDocument()
  })

  it('has nothing to share on an ordinary day', () => {
    dayOver(8)
    expect(screen.getByText('8-day streak.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Share/ })).toBeNull()
  })

  it("says so when the image couldn't be made", async () => {
    dayOver(7, vi.fn().mockResolvedValue('failed'))
    fireEvent.click(screen.getByRole('button', { name: 'Share your 7-day streak' }))
    expect(await screen.findByText("Couldn't create the image on this device.")).toBeInTheDocument()
  })
})
