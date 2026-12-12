import { describe, expect, it } from 'vitest'
import { PROFILE_PROMPTS } from '../data/profilePrompts'
import { EXTRAS, HEIGHTS, NO_PREFERENCES, type PlayerProfile } from '../game/profile'
import { LAND_USES, STATUSES } from '../data/schema'
import { PROFILE_CARD, packTags, profileCardLayout } from './profileCard'
import type { Measure, Op } from './shareCard'

// About half the font size per character: close enough to real fonts to test wrapping.
const measure: Measure = (text, font) => text.length * parseInt(font.split(' ')[1], 10) * 0.5
const texts = (ops: Op[]) => ops.flatMap((o) => (o.kind === 'text' ? [o.text] : []))

const profile: PlayerProfile = {
  version: 1,
  name: 'Swipe Fan',
  avatar: 'trolley',
  answers: [
    { prompt: 'ideal-neighborhood', answer: 'trolley-line' },
    { prompt: 'dealbreaker', answer: 'blank-walls' },
    { prompt: 'love-language', answer: 'bike-lanes' },
  ],
  lookingFor: { types: ['mixed-use'], heights: ['mid'], stages: [], extras: ['affordable-homes'] },
}

describe('profileCardLayout', () => {
  it('shows the name, all three prompts and answers, and what they are looking for', () => {
    const t = texts(profileCardLayout(profile, measure))
    expect(t).toContain('Swipe Fan')
    expect(t).toContain('Dating profile')
    for (const s of ['My ideal neighborhood…', 'Right on the trolley line', 'Dealbreaker…', 'My love language…', 'Protected bike lanes']) {
      expect(t.join('\n')).toContain(s)
    }
    expect(t).toContain('Mixed-use · Mid-rise · Affordable homes')
  })

  it('draws the avatar in the top left of the card', () => {
    const img = profileCardLayout(profile, measure).find((o) => o.kind === 'image')
    expect(img).toMatchObject({ x: PROFILE_CARD.x + 44, y: PROFILE_CARD.y + 44, w: 200, h: 200 })
  })

  it('uses a friendly name and "open to anything" when those are left empty', () => {
    const t = texts(profileCardLayout({ ...profile, name: '', lookingFor: NO_PREFERENCES }, measure))
    expect(t.join(' ')).toContain('Anonymous admirer')
    expect(t).toContain('Open to anything')
  })

  it('fits inside the card even with the longest answers, a long name and every preference', () => {
    const longest = PROFILE_PROMPTS.map((p) => ({ prompt: p.id, answer: [...p.answers].sort((a, b) => b.text.length - a.text.length)[0] }))
      .sort((a, b) => b.answer.text.length - a.answer.text.length)
      .slice(0, 3)
      .map((x) => ({ prompt: x.prompt, answer: x.answer.id }))
    const worst: PlayerProfile = {
      ...profile,
      name: 'Wwwwwwwwwww Wwwwwwwwwwww',
      answers: longest,
      lookingFor: { types: [...LAND_USES], heights: [...HEIGHTS], stages: [...STATUSES], extras: [...EXTRAS] },
    }
    const ops = profileCardLayout(worst, measure)
    const bottom = PROFILE_CARD.y + PROFILE_CARD.h
    const inside = ops.filter((o) => o.kind !== 'rect' || o.y > PROFILE_CARD.y + 20)
    for (const o of inside) {
      if (o.kind === 'text' && o.text === 'Swipe on San Diego buildings') continue
      if (o.kind === 'text' && o.y < PROFILE_CARD.y) continue // header above the card
      const end = o.kind === 'text' ? o.y : o.y + o.h
      expect(end, o.kind === 'text' ? o.text : o.kind).toBeLessThanOrEqual(bottom - 20)
    }
    // long text is cut to two lines with an ellipsis rather than overflowing
    const t = texts(ops)
    const tagLines = t.slice(t.indexOf('Looking for') + 1, t.indexOf('Swipe on San Diego buildings'))
    expect(tagLines).toHaveLength(3)
    expect(tagLines[2]).toMatch(/ \+\d+ more$/)
  })
})

describe('packTags', () => {
  const fits = (line: string) => line.length <= 20

  it('breaks lines between tags, never inside one', () => {
    expect(packTags(['Mixed-use', 'Mid-rise', 'Affordable homes'], fits, 3)).toEqual(['Mixed-use · Mid-rise', 'Affordable homes'])
  })

  it('ends with "+N more" when the tags need more lines than allowed', () => {
    const tags = ['Aaaaaaa', 'Bbbbbbb', 'Ccccccc', 'Ddddddd', 'Eeeeeee', 'Fffffff', 'Ggggggg']
    const lines = packTags(tags, fits, 2)
    expect(lines).toHaveLength(2)
    expect(lines[0]).toBe('Aaaaaaa · Bbbbbbb')
    expect(lines[1]).toMatch(/ \+\d+ more$/)
    const shown = lines.join(' · ').replace(/ \+\d+ more$/, '').split(' · ').length
    expect(Number(/\+(\d+)/.exec(lines[1])![1])).toBe(tags.length - shown)
  })
})
