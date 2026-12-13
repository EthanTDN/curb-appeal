import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import { MatchScreen } from './MatchScreen'

const building = (raw as Building[])[0]

function show(ofTheDay: boolean) {
  const share = vi.fn(async () => 'shared' as const)
  render(<MatchScreen building={building} link="https://curb-appeal.test/?b=x" ofTheDay={ofTheDay} onKeepSwiping={() => {}} onPortfolio={() => {}} share={share} />)
  return { share, user: userEvent.setup(), dialog: screen.getByRole('dialog', { name: "It's a match" }) }
}

describe('matching with the building of the day', () => {
  it('shows its tag on the match screen and passes it on to the shared image and text', async () => {
    const { share, user, dialog } = show(true)
    expect(within(dialog).getByText('Building of the day')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Share' }))
    expect(share).toHaveBeenCalledWith(building, expect.any(Function), 'https://curb-appeal.test/?b=x', true)
  })

  it('leaves any other match as it was', async () => {
    const { share, user, dialog } = show(false)
    expect(within(dialog).queryByText('Building of the day')).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Share' }))
    expect(share).toHaveBeenCalledWith(building, expect.any(Function), 'https://curb-appeal.test/?b=x', false)
  })
})

describe('saying hi', () => {
  it('offers to open the chat, with the portfolio as a link under it', async () => {
    const onChat = vi.fn()
    const onPortfolio = vi.fn()
    render(<MatchScreen building={building} link="https://curb-appeal.test/?b=x" onKeepSwiping={() => {}} onPortfolio={onPortfolio} onChat={onChat} share={vi.fn(async () => 'shared' as const)} />)
    const user = userEvent.setup()
    const dialog = screen.getByRole('dialog', { name: "It's a match" })
    await user.click(within(dialog).getByRole('button', { name: 'Say hi' }))
    expect(onChat).toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'See portfolio' }))
    expect(onPortfolio).toHaveBeenCalled()
  })

  it('keeps See portfolio as a button beside Share when there is no chat', () => {
    show(false)
    expect(screen.queryByRole('button', { name: 'Say hi' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'See portfolio' })).toHaveClass('btn')
  })
})
