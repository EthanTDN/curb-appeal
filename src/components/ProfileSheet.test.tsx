import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import type { AnswerFeeling } from '../game/chemistry'
import { ProfileSheet, type YourProfile } from './ProfileSheet'

const building = (raw as Building[])[0]
const love = (prompt: string, answer: string): AnswerFeeling => ({ prompt, answer, feeling: 'love' })
const wince = (prompt: string, answer: string): AnswerFeeling => ({ prompt, answer, feeling: 'wince' })

function show(yourProfile?: YourProfile) {
  render(<ProfileSheet building={building} matched={false} yourProfile={yourProfile} onClose={() => {}} />)
  return screen.getByRole('dialog')
}

const items = (dialog: HTMLElement) => within(dialog).queryAllByRole('listitem').map((li) => li.textContent)

describe('what the building makes of your profile', () => {
  it('says nothing about you without a profile', () => {
    const dialog = show()
    expect(dialog).not.toHaveTextContent(/their type|your answer|Your profile/)
    expect(items(dialog)).toEqual([])
  })

  it('lists the answers it loves, then the ones it winces at, by their topic', () => {
    const dialog = show({
      theirType: false,
      feelings: [wince('dealbreaker', 'parking-podium'), love('love-language', 'bike-lanes'), love('perfect-sunday', 'crane-watching')],
      boost: 0.1,
    })
    expect(items(dialog)).toEqual([
      'Loves your answer about bike lanes',
      'Loves your answer about crane watching',
      'Winces at your answer about parking podiums',
    ])
  })

  it('says a topic once when two answers share it', () => {
    // "No ground-floor retail" and "Ground-floor retail" are both about ground-floor retail.
    const dialog = show({ theirType: false, feelings: [love('dealbreaker', 'no-retail'), love('love-language', 'retail')], boost: 0.2 })
    expect(items(dialog)).toEqual(['Loves your answer about ground-floor retail'])
  })

  it('says whether you are their type, then what your profile does to the odds, without numbers', () => {
    const dialog = show({ theirType: true, feelings: [love('love-language', 'bike-lanes')], boost: 0.35 })
    expect(within(dialog).getByText('You’re their type.')).toBeInTheDocument()
    expect(within(dialog).getByText('Your profile makes them more likely to approve you back.')).toBeInTheDocument()
    expect(dialog.querySelector('.your-chances')).not.toHaveTextContent(/\d/)
    expect(dialog.querySelector('.your-chances')).not.toHaveClass('is-plain')
  })

  it('owns up when your profile makes them less likely', () => {
    const less = show({ theirType: false, feelings: [wince('dealbreaker', 'parking-podium')], boost: -0.1 })
    expect(less).not.toHaveTextContent('their type')
    expect(within(less).getByText('Your profile makes them a little less likely to approve you back.')).toBeInTheDocument()
  })

  it('says so when your profile makes no difference', () => {
    const same = show({ theirType: false, feelings: [], boost: 0 })
    expect(items(same)).toEqual([])
    expect(within(same).getByText('Your profile doesn’t change their chance of approving you back.')).toBeInTheDocument()
    // Just the one line, without the note around it.
    expect(same.querySelector('.your-chances')).toHaveClass('is-plain')
  })
})
