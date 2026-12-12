import { describe, expect, it } from 'vitest'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import { announceSwipe, announceUndo, type SwipeNews } from './announce'
import { DAILY_SEEN } from './game'

const [a, b] = raw as Building[]
const news = (extra: Partial<SwipeNews> = {}): SwipeNews => ({ building: a, direction: 'deny', matched: false, approvalsLeft: 10, next: b, end: null, ...extra })

describe('announceSwipe', () => {
  it('says what happened and what is next', () => {
    expect(announceSwipe(news())).toBe(`Denied ${a.name}. Next: ${b.name}, ${b.neighborhood}.`)
  })

  it('says whether an approval matched, and how many approvals are left', () => {
    expect(announceSwipe(news({ direction: 'approve', approvalsLeft: 9 }))).toBe(`Approved ${a.name}. No match this time. 9 approvals left. Next: ${b.name}, ${b.neighborhood}.`)
    expect(announceSwipe(news({ direction: 'approve', matched: true, approvalsLeft: 1 }))).toBe(
      `Approved ${a.name}. It's a match: it approved you back. 1 approval left. Next: ${b.name}, ${b.neighborhood}.`,
    )
  })

  it('says when the day is over, and why', () => {
    expect(announceSwipe(news({ direction: 'approve', approvalsLeft: 0, next: null, end: 'out-of-approvals' }))).toBe(`Approved ${a.name}. No match this time. That's all your approvals for today.`)
    expect(announceSwipe(news({ next: null, end: 'seen-limit' }))).toBe(`Denied ${a.name}. You've seen today's ${DAILY_SEEN} buildings.`)
    expect(announceSwipe(news({ next: null }))).toBe(`Denied ${a.name}. You've seen every building for today.`)
  })

  it('never promises a next building once a limit has ended the day', () => {
    expect(announceSwipe(news({ direction: 'approve', matched: true, approvalsLeft: 0, end: 'out-of-approvals' }))).not.toContain('Next:')
  })
})

describe('announceUndo', () => {
  it('says which building came back, and that the undo is spent', () => {
    expect(announceUndo(a)).toBe(`${a.name}, ${a.neighborhood}, is back on top. That was today's undo.`)
  })
})
