import { describe, expect, it } from 'vitest'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import { LAND_USE_COLOR } from '../theme'
import { SHARE_H, SHARE_W, type Op } from './shareCard'
import { topCardLayout, type TopBuilding } from './topCard'

const buildings = raw as Building[]
const b = buildings[0]
const measure = (s: string) => s.length * 50 // fake font: 50px per character
const top: TopBuilding = { building: b, approvals: 1412, heading: "This week's most approved", dates: 'Dec 7 – 13' }
const textsOf = (ops: Op[]) => ops.filter((o): o is Extract<Op, { kind: 'text' }> => o.kind === 'text').map((o) => o.text)

describe('topCardLayout', () => {
  const ops = topCardLayout(top, measure)
  const texts = textsOf(ops)

  it('shows the heading, the building, its neighborhood, its approvals and the dates', () => {
    expect(texts).toEqual(expect.arrayContaining(['Curb Appeal', "This week's most approved", b.neighborhood, '1,412', 'approvals', 'Dec 7 – 13', 'NO. 1']))
    expect(texts.join(' ')).toContain(b.name.split(' ')[0])
  })

  it('never mentions a denial or any other building', () => {
    const all = texts.join(' ')
    expect(all).not.toMatch(/den(y|ied|ial)/i)
    for (const other of buildings.slice(1)) expect(all).not.toContain(other.name)
  })

  it('uses the land-use color behind the drawing and stays inside the image', () => {
    expect(ops).toContainEqual(expect.objectContaining({ kind: 'rect', fill: LAND_USE_COLOR[b.landUse] }))
    expect(ops.filter((o) => o.kind === 'image')).toHaveLength(1)
    for (const o of ops) {
      expect(o.x).toBeGreaterThanOrEqual(0)
      expect(o.y).toBeLessThanOrEqual(SHARE_H)
      if (o.kind !== 'text') expect(o.x + o.w).toBeLessThanOrEqual(SHARE_W)
    }
  })

  it('wraps a long name to at most two lines, clear of the count below', () => {
    const long = topCardLayout({ ...top, building: { ...b, name: 'A Very Long Building Name That Keeps Going Forever' } }, measure)
    const nameLines = long.filter((o) => o.kind === 'text' && o.font.startsWith('400 88px'))
    expect(nameLines).toHaveLength(2)
    const count = long.find((o) => o.kind === 'text' && o.font.startsWith('700 132px'))!
    const neighborhood = long.find((o) => o.kind === 'text' && o.text === b.neighborhood)!
    // The count's digits are about 100px tall; they must start below the neighborhood line.
    expect(count.y - 100).toBeGreaterThan(neighborhood.y + 12)
  })

  it('says "approval" for one, and leaves the dates off for all time', () => {
    const one = textsOf(topCardLayout({ ...top, approvals: 1, heading: 'Most approved of all time', dates: '' }, measure))
    expect(one).toContain('approval')
    expect(one).not.toContain('approvals')
    expect(one).not.toContain('Dec 7 – 13')
    expect(one).not.toContain('')
  })

  it('puts the word after the count, however wide the count is', () => {
    const find = (list: Op[], text: string) => list.find((o) => o.kind === 'text' && o.text === text)!
    const word = find(ops, 'approvals')
    const count = find(ops, '1,412')
    expect(word.x).toBeGreaterThan(count.x + measure('1,412'))
    expect(word.y).toBe(count.y)
  })
})
