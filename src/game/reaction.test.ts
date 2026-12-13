import { describe, expect, it } from 'vitest'
import raw from '../test/buildings.json'
import { PROFILE_PROMPTS, findAnswer } from '../data/profilePrompts'
import { ANSWER_LINES, ANSWER_TEMPLATES, EXTRA_LINES, HEIGHT_LINES, STAGE_LINES, TYPE_LINE } from '../data/reactions'
import type { Building } from '../data/schema'
import { feelingAbout, type Feeling } from './chemistry'
import { NO_PREFERENCES, type LookingFor, type PlayerProfile, type ProfileAnswerChoice } from './profile'
import { reactionCandidates, reactionLine } from './reaction'

const all = raw as Building[]
// High-rise, mixed-use (so it has shops), under construction, with lots of homes and a space per home.
const building: Building = {
  ...all[0],
  id: 'reaction-test',
  name: 'Test Tower',
  landUse: 'mixed-use',
  status: 'under-construction',
  stats: { stories: 20, homes: 300, affordableHomes: 30, parkingSpaces: 400 },
}
const answer = (prompt: string, a: string): ProfileAnswerChoice => ({ prompt, answer: a })
const EVERY_ANSWER = PROFILE_PROMPTS.flatMap((p) => p.answers.map((a) => answer(p.id, a.id)))
/** The answers a building loves, winces at, or (null) doesn't mind. Worked out, so tuning the tastes can't break these tests. */
const felt = (b: Building, feeling: Feeling | null) => EVERY_ANSWER.filter((a) => feelingAbout(b, a.answer) === feeling)
const NEUTRAL = felt(building, null).slice(0, 3)
const profile = (over: Partial<PlayerProfile> = {}): PlayerProfile => ({
  version: 1,
  name: 'Sam',
  avatar: 'dog',
  answers: [answer('ideal-neighborhood', 'trolley-line'), answer('dealbreaker', 'blank-walls'), answer('way-to-my-heart', 'murals')],
  lookingFor: NO_PREFERENCES,
  ...over,
})
/** Everything Test Tower is. */
const everything: LookingFor = { types: ['mixed-use'], heights: ['high'], stages: ['under-construction'], extras: ['lots-of-homes'] }

/** Every line a building could say about one answer, before filling in its name. */
function linesAbout(a: ProfileAnswerChoice): string[] {
  const own = ANSWER_LINES[a.answer]
  return own ? [own] : ANSWER_TEMPLATES.map((t) => t.replace('{topic}', findAnswer(a.prompt, a.answer)!.topic))
}

describe('reactionLine', () => {
  it('has nothing to say without a profile', () => {
    expect(reactionLine(building, null)).toBeNull()
  })

  it('names the building and gives the same line every time for the same building and profile', () => {
    const line = reactionLine(building, profile({ answers: NEUTRAL }))
    expect(line).toMatch(/^Test Tower /)
    expect(reactionLine(building, profile({ answers: NEUTRAL }))).toBe(line)
    expect(reactionLine(building, profile({ answers: NEUTRAL, name: 'Renamed', avatar: 'taco' }))).toBe(line)
  })

  it('varies between buildings', () => {
    const lines = new Set(all.map((b) => reactionLine(b, profile())))
    expect(lines.size).toBeGreaterThan(1)
  })

  it('never says it liked an answer it winces at, and talks about one it loves if it loves any', () => {
    // Every sample building, with every set of answers to the first three prompts, and everything
    // Test Tower is as what the player is looking for.
    const [p1, p2, p3] = PROFILE_PROMPTS
    let loving = 0
    let wincing = 0
    for (const b of all) {
      for (const a1 of p1.answers) for (const a2 of p2.answers) for (const a3 of p3.answers) {
        const answers = [answer(p1.id, a1.id), answer(p2.id, a2.id), answer(p3.id, a3.id)]
        const line = reactionLine(b, profile({ answers, lookingFor: everything }))
        const about = (feeling: Feeling) =>
          answers.filter((a) => feelingAbout(b, a.answer) === feeling).flatMap(linesAbout).map((l) => l.replace('{building}', b.name))
        const what = `${b.id}: ${answers.map((a) => a.answer).join(', ')}`
        if (about('wince').length) wincing++
        expect(about('wince'), what).not.toContain(line)
        if (about('love').length) {
          loving++
          expect(about('love'), what).toContain(line)
        }
      }
    }
    // Both kinds really came up.
    expect(loving).toBeGreaterThan(0)
    expect(wincing).toBeGreaterThan(0)
  })
})

describe('reactionCandidates', () => {
  it('uses an answer’s own line, or a template with its topic', () => {
    const neutral = felt(building, null)
    const own = neutral.find((a) => ANSWER_LINES[a.answer])!
    const templated = neutral.find((a) => !ANSWER_LINES[a.answer])!
    const lines = reactionCandidates(building, profile({ answers: [own, templated] }))
    expect(lines).toContain(ANSWER_LINES[own.answer])
    expect(lines.some((l) => l.includes(`about ${findAnswer(templated.prompt, templated.answer)!.topic}.`))).toBe(true)
  })

  it('keeps to the answers the building loves, in the profile’s order, even when it is all you’re looking for', () => {
    const [first, second] = felt(building, 'love')
    const one = reactionCandidates(building, profile({ answers: [NEUTRAL[0], first, NEUTRAL[1]], lookingFor: everything }))
    expect(one).toHaveLength(1)
    expect(linesAbout(first)).toContain(one[0])

    const two = reactionCandidates(building, profile({ answers: [first, NEUTRAL[0], second], lookingFor: everything }))
    expect(two).toHaveLength(2)
    expect(linesAbout(first)).toContain(two[0])
    expect(linesAbout(second)).toContain(two[1])
  })

  it('leaves out the answers the building winces at', () => {
    const [winced] = felt(building, 'wince')
    expect(winced).toBeDefined()
    const lines = reactionCandidates(building, profile({ answers: [winced, NEUTRAL[0], NEUTRAL[1]] }))
    expect(lines).toHaveLength(2)
    for (const l of lines) expect([...linesAbout(NEUTRAL[0]), ...linesAbout(NEUTRAL[1])]).toContain(l)
  })

  it('has nothing to say about answers it only winces at, unless it is what you are looking for', () => {
    // A low-rise with lots of parking and no shops.
    const lowRise: Building = { ...building, name: 'Low Rise', landUse: 'residential', status: 'complete', stats: { stories: 2, homes: 10, parkingSpaces: 20 } }
    const winced = felt(lowRise, 'wince')
    expect(winced.length).toBeGreaterThan(0)
    expect(reactionCandidates(lowRise, profile({ answers: winced }))).toEqual([])
    expect(reactionLine(lowRise, profile({ answers: winced }))).toBeNull()
    expect(reactionLine(lowRise, profile({ answers: winced, lookingFor: { ...NO_PREFERENCES, types: ['residential'] } }))).toBe('Low Rise noticed you’re into residential buildings.')
  })

  it('mentions a trait only when the building really has it', () => {
    const wants = profile({ answers: NEUTRAL, lookingFor: { types: ['mixed-use', 'park'], heights: ['high'], stages: ['under-construction'], extras: ['lots-of-homes', 'low-parking'] } })
    const lines = reactionCandidates(building, wants)
    expect(lines).toContain(TYPE_LINE.replace('{type}', 'mixed-use'))
    expect(lines).toContain(HEIGHT_LINES.high)
    expect(lines).toContain(STAGE_LINES['under-construction'])
    expect(lines).toContain(EXTRA_LINES['lots-of-homes'])
    expect(lines).not.toContain(EXTRA_LINES['low-parking']) // 400 spaces for 300 homes

    const wrong = profile({ answers: NEUTRAL, lookingFor: { types: ['park'], heights: ['low'], stages: ['complete'], extras: ['low-parking'] } })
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
