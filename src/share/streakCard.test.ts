import { describe, expect, it } from 'vitest'
import { COLOR } from '../theme'
import { SHARE_H, SHARE_W, type Op } from './shareCard'
import { milestoneSentence, streakCardLayout, type StreakShare } from './streakCard'

const measure = (s: string) => s.length * 50 // fake font: 50px per character
const month: StreakShare = { days: 30, words: 'a whole month', address: 'curb-appeal.buildsd.org' }
const textsOf = (ops: Op[]) => ops.filter((o): o is Extract<Op, { kind: 'text' }> => o.kind === 'text')

describe('streakCardLayout', () => {
  const ops = streakCardLayout(month, measure)
  const texts = textsOf(ops).map((o) => o.text)

  it("shows the day count, the milestone's words, the game's name and address, and nothing else", () => {
    expect(texts).toEqual(['Curb Appeal', 'Daily streak', '30', 'days in a row', 'A whole month.', 'curb-appeal.buildsd.org'])
  })

  it('draws the flame once, in its own shape, on an orange band', () => {
    const images = ops.filter((o): o is Extract<Op, { kind: 'image' }> => o.kind === 'image')
    expect(images).toHaveLength(1)
    expect(images[0].w / images[0].h).toBeCloseTo(12 / 14)
    expect(ops).toContainEqual(expect.objectContaining({ kind: 'rect', fill: COLOR.flame }))
  })

  it('stays inside the image', () => {
    for (const o of ops) {
      expect(o.x).toBeGreaterThanOrEqual(0)
      expect(o.y).toBeLessThanOrEqual(SHARE_H)
      if (o.kind !== 'text') expect(o.x + o.w).toBeLessThanOrEqual(SHARE_W)
    }
  })

  it('puts "days in a row" just after the count, however many digits', () => {
    for (const days of [7, 365, 1000]) {
      const t = textsOf(streakCardLayout({ ...month, days }, measure))
      const count = t.find((o) => o.text === days.toLocaleString('en-US'))!
      const label = t.find((o) => o.text === 'days in a row')!
      expect(label.x).toBe(count.x + measure(count.text) + 24)
      expect(label.y).toBe(count.y)
    }
  })

  it('wraps long words to at most two lines, inside the card', () => {
    const t = textsOf(streakCardLayout({ ...month, words: 'a remarkably long and winding run of days that keeps on going' }, measure))
    const lines = t.filter((o) => o.font.includes('96px'))
    expect(lines.length).toBe(2)
    const cardBottom = 150 + 1060
    for (const l of lines) expect(l.y).toBeLessThan(cardBottom)
  })

  it('leaves the address out when there is none', () => {
    expect(textsOf(streakCardLayout({ ...month, address: '' }, measure)).map((o) => o.text)).not.toContain('')
    expect(textsOf(streakCardLayout({ ...month, address: '' }, measure))).toHaveLength(5)
  })
})

describe('milestoneSentence', () => {
  it('starts with a capital and ends with a full stop', () => {
    expect(milestoneSentence('triple digits')).toBe('Triple digits.')
  })
})
