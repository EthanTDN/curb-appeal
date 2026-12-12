import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ErrorBoundary } from './ErrorBoundary'

function Broken(): never {
  throw new Error('a bug in a screen')
}

describe('when a screen fails to draw', () => {
  afterEach(() => vi.restoreAllMocks())

  it('shows the game as usual when nothing is wrong', () => {
    render(<ErrorBoundary><p>the deck</p></ErrorBoundary>)
    expect(screen.getByText('the deck')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Something broke' })).not.toBeInTheDocument()
  })

  it('says so and offers to reload, where the page would otherwise go blank', async () => {
    // React reports the caught error to the console; keep the test output clean.
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const reload = vi.fn()
    render(<ErrorBoundary reload={reload}><Broken /></ErrorBoundary>)
    expect(screen.getByRole('heading', { name: 'Something broke' })).toBeInTheDocument()
    expect(screen.getByText('Reload the game to carry on. Your progress is saved.')).toBeInTheDocument()
    expect(screen.getByText('Curb Appeal')).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reload the game' }))
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
