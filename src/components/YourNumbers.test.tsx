import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { PlayerNumbers } from '../game/game'
import { YourNumbers } from './YourNumbers'

const none: PlayerNumbers = { approved: 0, denied: 0, matches: 0, bestStreak: 0, yesBack: null }
const numberFor = (label: string) => screen.getByText(label).nextElementSibling?.textContent

describe('Your numbers', () => {
  it('says what will show up before the first swipe', () => {
    render(<YourNumbers numbers={none} />)
    expect(screen.getByRole('region', { name: 'Your numbers' })).toHaveTextContent('show up here once you start swiping')
    expect(screen.queryByText('Approved')).toBeNull()
  })

  it('shows all-time approvals, denials, matches and the longest streak', () => {
    render(<YourNumbers numbers={{ approved: 1234, denied: 30567, matches: 9, bestStreak: 12, yesBack: 1 }} />)
    expect(numberFor('Approved')).toBe('1,234')
    expect(numberFor('Denied')).toBe('30,567')
    expect(numberFor('Matches')).toBe('9')
    expect(numberFor('Longest streak')).toBe('12 days')
    expect(screen.getByText(/approve you back/)).toHaveTextContent('Buildings approve you back 1% of the time.')
  })

  it('says one day, not one days', () => {
    render(<YourNumbers numbers={{ ...none, approved: 1, bestStreak: 1 }} />)
    expect(numberFor('Longest streak')).toBe('1 day')
  })

  it('leaves out the approve-back rate until there are enough approvals', () => {
    render(<YourNumbers numbers={{ ...none, approved: 3, matches: 2, bestStreak: 1 }} />)
    expect(screen.queryByText(/approve you back/)).toBeNull()
  })

  it("doesn't round a few matches down to 0%", () => {
    render(<YourNumbers numbers={{ ...none, approved: 400, matches: 1, bestStreak: 3, yesBack: 0 }} />)
    expect(screen.getByText(/approve you back/)).toHaveTextContent('less than 1%')
  })
})
