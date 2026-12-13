import { describe, expect, it } from 'vitest'
import { pageTitle } from './pageTitle'

describe('pageTitle', () => {
  it("is the game's name while swiping", () => {
    expect(pageTitle('swipe')).toBe('Curb Appeal')
  })

  it('names the page', () => {
    expect(pageTitle('portfolio')).toBe('Your portfolio | Curb Appeal')
    expect(pageTitle('leaderboards')).toBe('Leaderboards | Curb Appeal')
    expect(pageTitle('you')).toBe('You | Curb Appeal')
    expect(pageTitle('team')).toBe('Team stats | Curb Appeal')
  })

  it('names the building whose profile is open, whatever page is behind it', () => {
    expect(pageTitle('swipe', 'Lorem Lofts')).toBe('Lorem Lofts | Curb Appeal')
    expect(pageTitle('portfolio', 'Lorem Lofts')).toBe('Lorem Lofts | Curb Appeal')
    expect(pageTitle('portfolio', null)).toBe('Your portfolio | Curb Appeal')
  })
})
