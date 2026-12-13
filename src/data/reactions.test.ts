// Checks every line in reactions.ts: placeholders, length (so it fits on the match screen), no
// repeats, keys that point at real answers and traits, and enough generic templates for variety.
import { describe, expect, it } from 'vitest'
import raw from '../test/buildings.json'
import { EXTRAS, HEIGHTS } from '../game/profile'
import { PROFILE_PROMPTS } from './profilePrompts'
import { ANSWER_LINES, ANSWER_TEMPLATES, EXTRA_LINES, HEIGHT_LINES, STAGE_LINES, TYPE_LINE } from './reactions'
import { LAND_USE_LABEL, STATUSES, type Building } from './schema'
import { TASTES } from './tastes'

// Measured from the lines that were here before this test, with the longest sample building name
// (and, for templates, the longest answer topic) filled in.
const MAX_ANSWER_LINE = 73
const MAX_TEMPLATE_LINE = 96
const MAX_TRAIT_LINE = 87
const MIN_TEMPLATES = 3

const longestName = (raw as Building[]).map((b) => b.name).reduce((a, b) => (b.length > a.length ? b : a))
const answers = PROFILE_PROMPTS.flatMap((p) => p.answers)
const placeholders = (l: string) => [...l.matchAll(/\{(\w+)\}/g)].map((m) => m[1])
const filled = (l: string) => l.replace('{building}', longestName)

describe('reactions.ts', () => {
  const traitLines = [...Object.values(HEIGHT_LINES), ...Object.values(STAGE_LINES), ...Object.values(EXTRA_LINES)]
  const everyLine = [...ANSWER_TEMPLATES, ...Object.values(ANSWER_LINES), TYPE_LINE, ...traitLines]

  it('every line is non-empty, starts with the building, and uses only placeholders the code fills in', () => {
    for (const l of everyLine) {
      expect(l.trim().length, l).toBeGreaterThan('{building} '.length)
      expect(l.startsWith('{building} '), l).toBe(true)
      expect(l).toBe(l.trim())
    }
    for (const t of ANSWER_TEMPLATES) expect(placeholders(t).sort(), t).toEqual(['building', 'topic'])
    for (const l of Object.values(ANSWER_LINES)) expect(placeholders(l), l).toEqual(['building'])
    expect(placeholders(TYPE_LINE).sort()).toEqual(['building', 'type'])
    for (const l of traitLines) expect(placeholders(l), l).toEqual(['building'])
  })

  it('every line fits with the longest building name', () => {
    for (const l of Object.values(ANSWER_LINES)) expect(filled(l).length, l).toBeLessThanOrEqual(MAX_ANSWER_LINE)
    for (const t of ANSWER_TEMPLATES)
      for (const a of answers) expect(filled(t.replace('{topic}', a.topic)).length, `${t} / ${a.topic}`).toBeLessThanOrEqual(MAX_TEMPLATE_LINE)
    for (const label of Object.values(LAND_USE_LABEL))
      expect(filled(TYPE_LINE.replace('{type}', label.toLowerCase())).length, label).toBeLessThanOrEqual(MAX_TRAIT_LINE)
    for (const l of traitLines) expect(filled(l).length, l).toBeLessThanOrEqual(MAX_TRAIT_LINE)
  })

  it('has no line twice', () => {
    expect(new Set(everyLine).size).toBe(everyLine.length)
  })

  it('keys refer to real answers, heights, stages and extras, and every one of them has a line', () => {
    const ids = answers.map((a) => a.id)
    for (const id of Object.keys(ANSWER_LINES)) {
      expect(ids, id).toContain(id)
      expect(TASTES[id], id).toBeDefined()
    }
    expect(Object.keys(HEIGHT_LINES).sort()).toEqual([...HEIGHTS].sort())
    expect(Object.keys(EXTRA_LINES).sort()).toEqual([...EXTRAS].sort())
    expect(Object.keys(STAGE_LINES).sort()).toEqual([...STATUSES].sort())
  })

  it('has enough generic templates, and most answers have a line of their own', () => {
    expect(ANSWER_TEMPLATES.length).toBeGreaterThanOrEqual(MIN_TEMPLATES)
    expect(Object.keys(ANSWER_LINES).length).toBeGreaterThanOrEqual(answers.length - 4)
  })
})
