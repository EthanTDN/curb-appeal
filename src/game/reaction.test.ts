import { describe, expect, it } from 'vitest'
import raw from '../test/buildings.json'
import { PROFILE_PROMPTS } from '../data/profilePrompts'
import { ANSWER_LINES, ANSWER_TEMPLATES, EXTRA_LINES, HEIGHT_LINES, STAGE_LINES, TYPE_LINE } from '../data/reactions'
import type { Building } from '../data/schema'
import { NO_PREFERENCES, type PlayerProfile } from './profile'
import { reactionCandidates, reactionLine } from './reaction'

const all = raw as Building[]
const building: Building = {
  ...all[0],
  id: 'reaction-test',
  name: 'Test Tower',
  landUse: 'mixed-use',
  status: 'under-construction',
  stats: { stories: 20, homes: 300, affordableHomes: 30, parkingSpaces: 400 },
}
const profile = (over: Partial<PlayerProfile> = {}): PlayerProfile => ({
  version: 1,
  name: 'Sam',
  avatar: 'dog',
  answers: [
    { prompt: 'ideal-neighborhood', answer: 'trolley-line' },
    { prompt: 'dealbreaker', answer: 'blank-walls' },
    { prompt: 'way-to-my-heart', answer: 'murals' },
  ],
  lookingFor: NO_PREFERENCES,
  ...over,
})

describe('reactionLine', () => {
  it('has nothing to say without a profile', () => {
    expect(reactionLine(building, null)).toBeNull()
  })

  it('names the building and gives the same line every time for the same building and profile', () => {
    const line = reactionLine(building, profile())
    expect(line).toMatch(/^Test Tower /)
    expect(reactionLine(building, profile())).toBe(line)
    expect(reactionLine(building, profile({ name: 'Renamed', avatar: 'taco' }))).toBe(line)
  })

  it('varies between buildings', () => {
    const lines = new Set(all.map((b) => reactionLine(b, profile())))
    expect(lines.size).toBeGreaterThan(1)
  })
})

describe('reactionCandidates', () => {
  it('uses an answer’s own line, or a template with its topic', () => {
    const lines = reactionCandidates(building, profile())
    expect(lines).toContain(ANSWER_LINES['trolley-line'])
    expect(lines).toContain(ANSWER_LINES['blank-walls'])
    expect(lines.some((l) => l.includes('about murals'))).toBe(true)
  })

  it('mentions a trait only when the building really has it', () => {
    const wants = profile({ lookingFor: { types: ['mixed-use', 'park'], heights: ['high'], stages: ['under-construction'], extras: ['lots-of-homes', 'low-parking'] } })
    const lines = reactionCandidates(building, wants)
    expect(lines).toContain(TYPE_LINE.replace('{type}', 'mixed-use'))
    expect(lines).toContain(HEIGHT_LINES.high)
    expect(lines).toContain(STAGE_LINES['under-construction'])
    expect(lines).toContain(EXTRA_LINES['lots-of-homes'])
    expect(lines).not.toContain(EXTRA_LINES['low-parking']) // 400 spaces for 300 homes

    const wrong = profile({ lookingFor: { types: ['park'], heights: ['low'], stages: ['complete'], extras: ['low-parking'] } })
    const traitLines = [TYPE_LINE.replace('{type}', 'park'), HEIGHT_LINES.low, STAGE_LINES.complete, EXTRA_LINES['low-parking']]
    expect(reactionCandidates(building, wrong).filter((l) => traitLines.includes(l))).toEqual([])
  })
})

describe('reaction lines', () => {
  const longName = 'The Extremely Long Building Name'
  const everyLine = [
    ...ANSWER_TEMPLATES.flatMap((t) => PROFILE_PROMPTS.flatMap((p) => p.answers.map((a) => t.replace('{topic}', a.topic)))),
    ...Object.values(ANSWER_LINES), TYPE_LINE.replace('{type}', 'mixed-use'),
    ...Object.values(HEIGHT_LINES), ...Object.values(STAGE_LINES), ...Object.values(EXTRA_LINES),
  ]

  it('all start with the building and stay short enough for a phone', () => {
    for (const l of everyLine) {
      expect(l.startsWith('{building} ')).toBe(true)
      expect(l.replace('{building}', longName).length, l).toBeLessThanOrEqual(110)
    }
  })

  it('only have lines for answers that exist', () => {
    const ids = PROFILE_PROMPTS.flatMap((p) => p.answers.map((a) => a.id))
    for (const id of Object.keys(ANSWER_LINES)) expect(ids).toContain(id)
  })
})
