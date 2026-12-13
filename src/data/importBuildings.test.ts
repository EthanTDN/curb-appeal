// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import fixture from '../test/buildings.json'
import type { IdRegistry } from './ids'
import { COLUMNS, PROMPT_QUESTIONS, describeImport, formatBuildings, idFromName, importBuildings, parseTable, type Column } from './importBuildings'
import { validateBuildings, type Building } from './schema'

const samples = fixture as Building[]
const sampleIds: IdRegistry = Object.fromEntries(samples.map((b) => [b.id, 'active']))

/** A row that imports cleanly. Tests change one thing at a time. */
const GOOD: Partial<Record<Column, string>> = {
  checked: 'yes',
  name: 'The Example on Fifth',
  neighborhood: 'Hillcrest',
  address: '1234 Example Ave',
  'land use': 'mixed-use',
  status: 'under-construction',
  rarity: 'uncommon',
  stories: '7',
  'height ft': '85',
  homes: '120',
  'affordable homes': '12',
  'commercial sq ft': '4,000',
  'parking spaces': '0',
  year: '2027',
  architect: 'Example Architects',
  developer: 'Example Development Co.',
  'article url': 'https://buildsd.org/stories/the-example-on-fifth',
  bio: "Zero parking spaces and zero regrets. I'm 120 homes over a corner cafe.",
  'prompt 1': 'Green flags',
  'answer 1': 'You own a bike, or at least a nice pair of walking shoes.',
  'prompt 2': "I'm weirdly proud of",
  'answer 2': 'My corner. Floor-to-ceiling glass.',
}
const row = (over: Partial<Record<Column, string>> = {}) => ({ ...GOOD, ...over })
const table = (...rows: Partial<Record<Column, string>>[]) => [[...COLUMNS], ...rows.map((r) => COLUMNS.map((c) => r[c] ?? ''))]
const run = (rows: Partial<Record<Column, string>>[], existing: Building[] = samples, registry: IdRegistry = sampleIds, options = {}) =>
  importBuildings(table(...rows), existing, registry, options)
const problemsOf = (over: Partial<Record<Column, string>>) => run([row(over)]).problems.flatMap((p) => p.messages)
/** The building a good row turns into. */
const imported = (over: Partial<Record<Column, string>> = {}) => run([row(over)]).added[0]

describe('parseTable', () => {
  it('reads plain comma-separated lines', () => {
    expect(parseTable('a,b,c\n1,2,3\n')).toEqual([['a', 'b', 'c'], ['1', '2', '3']])
  })

  it('keeps commas, line breaks and doubled quotes inside quoted cells', () => {
    expect(parseTable('name,bio\n"Fifth, The","She said ""hi"".\nTwice."\n')).toEqual([['name', 'bio'], ['Fifth, The', 'She said "hi".\nTwice.']])
  })

  it('reads Windows line endings and a byte-order mark, as Excel saves them', () => {
    expect(parseTable('\uFEFFa,b\r\n1,2\r\n')).toEqual([['a', 'b'], ['1', '2']])
  })

  it('reads a paste from a spreadsheet (tabs) and Excel in some countries (semicolons)', () => {
    expect(parseTable('a\tb\n1, one\t2')).toEqual([['a', 'b'], ['1, one', '2']])
    expect(parseTable('a;b\n1;2')).toEqual([['a', 'b'], ['1', '2']])
  })

  it('keeps empty cells and a last line with no line break', () => {
    expect(parseTable('a,b,c\n,,x')).toEqual([['a', 'b', 'c'], ['', '', 'x']])
  })
})

describe('idFromName', () => {
  it('makes a lowercase, dashed id', () => {
    expect(idFromName('The Example on Fifth')).toBe('the-example-on-fifth')
    expect(idFromName("  Café & Bar — O'Brien's Lofts (Phase 2) ")).toBe('cafe-and-bar-obriens-lofts-phase-2')
  })
})

describe('a good row', () => {
  it('becomes a valid building with the fields in the usual order', () => {
    const b = imported()
    expect(b).toEqual({
      id: 'the-example-on-fifth',
      name: 'The Example on Fifth',
      neighborhood: 'Hillcrest',
      address: '1234 Example Ave',
      landUse: 'mixed-use',
      status: 'under-construction',
      stats: { stories: 7, heightFt: 85, homes: 120, affordableHomes: 12, commercialSqft: 4000, parkingSpaces: 0, year: 2027 },
      architect: 'Example Architects',
      developer: 'Example Development Co.',
      photos: [],
      articleUrl: 'https://buildsd.org/stories/the-example-on-fifth',
      bio: "Zero parking spaces and zero regrets. I'm 120 homes over a corner cafe.",
      prompts: [
        { question: 'Green flags', answer: 'You own a bike, or at least a nice pair of walking shoes.' },
        { question: "I'm weirdly proud of", answer: 'My corner. Floor-to-ceiling glass.' },
      ],
      rarity: 'uncommon',
    })
    expect(Object.keys(b)).toEqual(['id', 'name', 'neighborhood', 'address', 'landUse', 'status', 'stats', 'architect', 'developer', 'photos', 'articleUrl', 'bio', 'prompts', 'rarity'])
    expect(validateBuildings([b])).toEqual([])
  })

  it('is never marked as a sample', () => {
    expect(imported()).not.toHaveProperty('placeholder')
  })

  it('leaves out what the spreadsheet leaves out, and never fills a fact in', () => {
    const b = imported({ 'height ft': '', homes: '', 'affordable homes': '', 'commercial sq ft': '', 'parking spaces': '', year: '', architect: '', developer: '' })
    expect(b.stats).toEqual({ stories: 7 })
    expect(b).not.toHaveProperty('architect')
    expect(b).not.toHaveProperty('developer')
  })

  it('keeps zero parking spaces: zero is a fact, not a blank', () => {
    expect(imported({ 'parking spaces': '0' }).stats.parkingSpaces).toBe(0)
  })

  it('reads choices however they are capitalised or spaced', () => {
    const b = imported({ 'land use': 'Mixed Use', status: 'Under Construction', rarity: 'LANDMARK' })
    expect([b.landUse, b.status, b.rarity]).toEqual(['mixed-use', 'under-construction', 'landmark'])
    expect(imported({ status: 'Completed' }).status).toBe('complete')
    expect(imported({ 'land use': 'Healthcare' }).landUse).toBe('healthcare')
    expect(imported({ 'land use': 'Health care' }).landUse).toBe('healthcare')
  })

  it('spells prompt questions the way the guide does', () => {
    const b = imported({ 'prompt 1': 'green flags...', 'prompt 2': 'we’ll get along if' })
    expect(b.prompts.map((p) => p.question)).toEqual(['Green flags', "We'll get along if"])
  })

  it('goes in as common when the rarity is empty, and says so', () => {
    const report = run([row({ rarity: '' })])
    expect(report.added[0].rarity).toBe('common')
    expect(report.defaultedRarity).toBe(1)
  })

  it('takes its id from the id column when there is one', () => {
    expect(imported({ id: 'fifth-and-example' }).id).toBe('fifth-and-example')
  })

  it('tidies stray spaces and line breaks in text', () => {
    expect(imported({ name: '  The   Example on Fifth ', bio: 'One.\nTwo.' })).toMatchObject({ name: 'The Example on Fifth', bio: 'One. Two.' })
  })

  it('reads up to three photos', () => {
    const b = imported({
      'photo 1': 'photos/example-1.jpg', 'photo 1 alt': 'Seven-story building with a glass corner', 'photo 1 credit': 'Photo by Jane Doe for BuildSD',
      'photo 2': 'https://photos.buildsd.org/example-2.webp', 'photo 2 alt': 'The courtyard', 'photo 2 credit': 'BuildSD',
    })
    expect(b.photos).toEqual([
      { src: 'photos/example-1.jpg', alt: 'Seven-story building with a glass corner', credit: 'Photo by Jane Doe for BuildSD' },
      { src: 'https://photos.buildsd.org/example-2.webp', alt: 'The courtyard', credit: 'BuildSD' },
    ])
  })

  it('accepts headings written like the data file, and extra columns', () => {
    const headings = ['Checked', 'Name', 'Neighborhood', 'Address', 'landUse', 'Status', 'Stories', 'articleUrl', 'Bio', 'Prompt 1', 'Answer 1', 'Prompt 2', 'Answer 2', 'Parking', 'Notes']
    const cells = ['x', 'Tower', 'Downtown', '1 A St', 'commercial', 'proposed', '30', 'https://buildsd.org/tower', 'Tall.', 'Looking for', 'Tenants.', 'Dealbreaker', 'Beige.', '12', 'ask Sam']
    const report = importBuildings([headings, cells], [], {})
    expect(report.problems).toEqual([])
    expect(report.added[0]).toMatchObject({ id: 'tower', landUse: 'commercial', stats: { stories: 30, parkingSpaces: 12 } })
    expect(report.ignoredColumns).toEqual(['Notes'])
  })
})

describe('a row that needs fixing', () => {
  it.each<[string, Partial<Record<Column, string>>, RegExp]>([
    ['no name', { name: '' }, /^name is required$/],
    ['no neighborhood', { neighborhood: '' }, /^neighborhood is required$/],
    ['no address', { address: '' }, /^address is required$/],
    ['no bio', { bio: '' }, /^bio is required$/],
    ['a bio over 280 characters', { bio: 'x'.repeat(281) }, /^bio must be 280 characters or fewer \(it is 281\)$/],
    ['no stories', { stories: '' }, /^stories is required$/],
    ['zero stories', { stories: '0' }, /^stories must be at least 1 \(found "0"\)$/],
    ['stories that are not a number', { stories: 'about 30' }, /^stories must be a whole number with no units \(found "about 30"\)$/],
    ['a number with units', { 'height ft': '85 ft' }, /^height ft must be a whole number with no units \(found "85 ft"\)$/],
    ['a decimal', { 'height ft': '85.5' }, /^height ft must be a whole number/],
    ['a range', { homes: '100-120' }, /^homes must be a whole number/],
    ['a guess', { homes: 'about 120' }, /^homes must be a whole number/],
    ['more affordable homes than homes', { homes: '10', 'affordable homes': '12' }, /^affordable homes cannot be more than homes$/],
    ['a year that is not a year', { year: '27' }, /^year must be a four-digit year \(found "27"\)$/],
    ['an unknown land use', { 'land use': 'castle' }, /^land use must be one of: residential, mixed-use, commercial, civic, healthcare, park \(found "castle"\)$/],
    ['no land use', { 'land use': '' }, /^land use is required: residential/],
    ['an unknown status', { status: 'vibes' }, /^status must be one of: proposed, approved, under-construction, complete \(found "vibes"\)$/],
    ['no status', { status: '' }, /^status is required: proposed/],
    ['an unknown rarity', { rarity: 'epic' }, /^rarity must be one of: common, uncommon, rare, landmark \(found "epic"\)$/],
    ['no article', { 'article url': '' }, /^article url is required/],
    ['an article that is not a web address', { 'article url': 'buildsd.org/story' }, /^article url is required/],
    ["the template's example article", { 'article url': 'https://example.com/buildsd-article' }, /still the template's example address/],
    ['only one prompt', { 'prompt 2': '', 'answer 2': '' }, /^needs at least 2 prompts, each with an answer$/],
    ['a prompt with no answer', { 'answer 2': '' }, /^prompt 2 needs both a question and an answer$/],
    ['a question that is not on the list', { 'prompt 1': 'Favourite food' }, /^prompt 1 must be one of the ten questions in CONTENT-GUIDE.md \(found "Favourite food"\)$/],
    ['the same question twice', { 'prompt 2': 'Green flags' }, /^prompt 2 repeats the question "Green flags"$/],
    ['an id with capitals or spaces', { id: 'The Example' }, /^id must be lowercase letters, digits and dashes \(found "The Example"\)$/],
    ['a name no id can be made from', { name: '!!!' }, /^can't make an id from this name/],
    ['a photo with no description', { 'photo 1': 'photos/a.jpg', 'photo 1 credit': 'BuildSD' }, /^photo 1 needs a description/],
    ['a photo with no credit', { 'photo 1': 'photos/a.jpg', 'photo 1 alt': 'A tower' }, /^photo 1 needs a credit/],
    ['a credit with no photo', { 'photo 2 credit': 'BuildSD' }, /^photo 2 has a description or credit but no file$/],
    ['a photo somewhere else on disk', { 'photo 1': 'C:\\Users\\me\\tower.jpg', 'photo 1 alt': 'A', 'photo 1 credit': 'B' }, /^photo 1 must be a file in public\/photos\//],
    ['a photo over plain http', { 'photo 1': 'http://photos.buildsd.org/a.jpg', 'photo 1 alt': 'A', 'photo 1 credit': 'B' }, /^photo 1 must be an https address$/],
  ])('%s', (_what, over, message) => {
    const messages = problemsOf(over)
    expect(messages.some((m) => message.test(m)), messages.join(' | ')).toBe(true)
    expect(messages).toHaveLength(1)
  })

  it('checks that a photo file is really there, when it can', () => {
    const photo = { 'photo 1': 'photos/missing.jpg', 'photo 1 alt': 'A tower', 'photo 1 credit': 'BuildSD' }
    expect(run([row(photo)], samples, sampleIds, { photoExists: () => false }).problems[0].messages).toEqual(['photo 1: there is no file at public/photos/missing.jpg'])
    expect(run([row(photo)], samples, sampleIds, { photoExists: () => true }).problems).toEqual([])
  })

  it('names the row as the spreadsheet numbers it, and lists every problem at once', () => {
    const report = run([row({ name: 'First Tower' }), row({ name: 'Second Tower', stories: '', bio: '' })])
    expect(report.problems).toEqual([{ row: 3, name: 'Second Tower', messages: ['bio is required', 'stories is required'] }])
    expect(report.ok).toBe(false)
  })

  it('stops the whole import: nothing goes in until every checked row is right', () => {
    const report = run([row({ name: 'Good Tower' }), row({ name: 'Bad Tower', stories: 'tall' })])
    expect(report.ok).toBe(false)
    expect(describeImport(report, false).join('\n')).toMatch(/1 checked row has problems[\s\S]*Row 3, Bad Tower:\n {4}- stories must be a whole number[\s\S]*Once those are fixed:\nWould add 1 building: Good Tower\./)
  })
})

describe('the "checked" column', () => {
  it.each(['', 'no', 'No', 'n', 'false', '0', '  '])('leaves a row out while it says "%s"', (checked) => {
    const report = run([row({ checked, stories: 'not even valid' })])
    expect(report.unchecked).toEqual([{ row: 2, name: 'The Example on Fifth' }])
    expect(report.added).toEqual([])
    expect(report.problems).toEqual([])
  })

  it.each(['yes', 'x', 'JD', '✓', 'checked 12/12'])('lets a row in once a person has put "%s"', (checked) => {
    expect(run([row({ checked })]).added).toHaveLength(1)
  })

  it('is required: a spreadsheet without the column imports nothing', () => {
    const [headings, cells] = table(row())
    const report = importBuildings([headings.slice(1), cells.slice(1)], samples, sampleIds)
    expect(report.tableProblems).toEqual(['The first row must have these column headings, and they are missing: checked.'])
    expect(report.added).toEqual([])
  })
})

describe('ids stay permanent', () => {
  const real = imported()
  const withReal = [...samples, real]
  const idsWithReal: IdRegistry = { ...sampleIds, [real.id]: 'active' }

  it('updates a building that is already in the game, in place', () => {
    const report = run([row({ homes: '130' })], withReal, idsWithReal)
    expect(report.added).toEqual([])
    expect(report.updated.map((b) => b.stats.homes)).toEqual([130])
    expect(report.buildings.map((b) => b.id)).toEqual(withReal.map((b) => b.id))
    expect(report.ok).toBe(true)
  })

  it('counts a row that matches the game as unchanged, and has nothing to do', () => {
    const report = run([row()], withReal, idsWithReal)
    expect(report.unchanged).toBe(1)
    expect(report.updated).toEqual([])
    expect(report.ok).toBe(false)
    expect(describeImport(report, false)[0]).toBe('Nothing to change: every checked row already matches the game.')
  })

  it('catches a rename, which would otherwise add a second copy and orphan matches', () => {
    const report = run([row({ name: 'Fifth & Example' })], withReal, idsWithReal)
    expect(report.problems[0].messages).toEqual([
      'looks like "The Example on Fifth" under a new name (same address and article). To keep players\' matches, put its id "the-example-on-fifth" in this row\'s id column.',
    ])
  })

  it('renames a building when its id is in the id column', () => {
    const report = run([row({ id: 'the-example-on-fifth', name: 'Fifth & Example' })], withReal, idsWithReal)
    expect(report.updated.map((b) => [b.id, b.name])).toEqual([['the-example-on-fifth', 'Fifth & Example']])
    expect(report.buildings).toHaveLength(withReal.length)
  })

  it('refuses two rows with the same id', () => {
    const report = run([row(), row({ address: '99 Other St' })])
    expect(report.problems).toEqual([{ row: 3, name: 'The Example on Fifth', messages: ['has the same id "the-example-on-fifth" as row 2. If they are different buildings, give one its own id in the id column.'] }])
  })

  it('refuses the id of a building that was removed', () => {
    const report = run([row()], samples, { ...sampleIds, 'the-example-on-fifth': 'retired' })
    expect(report.problems[0].messages[0]).toMatch(/belonged to a building that was removed/)
  })

  it("refuses a sample building's id", () => {
    expect(problemsOf({ name: 'Lorem Lofts' })[0]).toMatch(/belongs to a sample building/)
  })

  it('leaves buildings the spreadsheet does not mention alone, and lists them', () => {
    const report = run([row({ name: 'Another Tower', address: '5 B St' })], withReal, idsWithReal)
    expect(report.notInSheet).toEqual(['the-example-on-fifth'])
    expect(report.buildings.map((b) => b.id)).toEqual([...withReal.map((b) => b.id), 'another-tower'])
  })

  it('does not call a building missing while its row waits for a re-check', () => {
    expect(run([row({ checked: '' })], withReal, idsWithReal).notInSheet).toEqual([])
  })
})

describe('retiring the samples', () => {
  it('keeps them by default and says how to take them out', () => {
    const report = run([row()])
    expect(report.samples).toHaveLength(10)
    expect(report.retired).toEqual([])
    expect(describeImport(report, false).at(-1)).toBe('10 made-up sample buildings are still in the game. Add --retire-samples to take them out.')
  })

  it('takes every sample out and nothing else', () => {
    const report = run([row()], samples, sampleIds, { retireSamples: true })
    expect(report.retired).toEqual(samples.map((b) => b.id))
    expect(report.buildings.map((b) => b.id)).toEqual(['the-example-on-fifth'])
    expect(report.samples).toEqual([])
    expect(report.ok).toBe(true)
  })

  it('refuses to leave the game with no buildings', () => {
    const report = run([row({ checked: '' })], samples, sampleIds, { retireSamples: true })
    expect(report.ok).toBe(false)
    expect(report.tableProblems[0]).toMatch(/leave the game with no buildings/)
  })
})

describe('the report', () => {
  it('says what a dry run would do', () => {
    const report = run([row({ rarity: '' }), row({ name: 'Unchecked Tower', checked: '' })])
    expect(describeImport(report, false)).toEqual([
      'Would add 1 building: The Example on Fifth.',
      '1 row has no rarity, so it goes in as common.',
      '1 row is waiting for a person to check it (empty "checked" column) and was left out: Unchecked Tower.',
      '10 made-up sample buildings are still in the game. Add --retire-samples to take them out.',
    ])
  })

  it('says what was done', () => {
    const report = run([row()], samples, sampleIds, { retireSamples: true })
    expect(describeImport(report, true)).toEqual(['Added 1 building: The Example on Fifth.', 'Took out 10 sample buildings.'])
  })

  it('keeps long lists short', () => {
    const rows = Array.from({ length: 12 }, (_, i) => row({ name: `Tower ${i + 1}`, address: `${i} A St` }))
    expect(describeImport(run(rows), false)[0]).toBe('Would add 12 buildings: Tower 1, Tower 2, Tower 3, Tower 4, Tower 5, Tower 6, Tower 7, Tower 8, and 4 more.')
  })

  it('says so when no row is checked yet', () => {
    expect(describeImport(run([row({ checked: '' })]), false)[0]).toBe('Nothing to import: no row is marked as checked.')
  })
})

describe('formatBuildings', () => {
  it('writes the file exactly as it is laid out by hand', () => {
    const file = readFileSync(new URL('../test/buildings.json', import.meta.url), 'utf8')
    expect(formatBuildings(JSON.parse(file))).toBe(file)
  })

  it('writes photos one to a line', () => {
    const b = imported({ 'photo 1': 'photos/a.jpg', 'photo 1 alt': 'A tower', 'photo 1 credit': 'BuildSD' })
    expect(formatBuildings([b])).toContain('    "photos": [\n      { "src": "photos/a.jpg", "alt": "A tower", "credit": "BuildSD" }\n    ],\n')
    expect(JSON.parse(formatBuildings([b]))).toEqual([b])
  })
})

describe('the template (buildings-template.csv)', () => {
  const template = parseTable(readFileSync(new URL('../../buildings-template.csv', import.meta.url), 'utf8'))

  it('has every column, in order', () => {
    expect(template[0]).toEqual([...COLUMNS])
  })

  it('carries one example row that is not marked as checked, so it can never be imported by accident', () => {
    const report = importBuildings(template, samples, sampleIds)
    expect(report.unchecked).toEqual([{ row: 2, name: 'The Example on Fifth' }])
    expect(report.added).toEqual([])
  })

  it('is refused even if someone marks the example as checked, because its article is made up', () => {
    const checked = [template[0], ['yes', ...template[1].slice(1)]]
    expect(importBuildings(checked, samples, sampleIds).problems[0].messages).toEqual(["article url is still the template's example address; link the BuildSD story"])
  })
})

describe('the ten questions', () => {
  it('cover every question the sample buildings use', () => {
    const used = new Set(samples.flatMap((b) => b.prompts.map((p) => p.question)))
    for (const q of used) expect(PROMPT_QUESTIONS).toContain(q)
  })

  it('match the list in CONTENT-GUIDE.md', () => {
    const guide = readFileSync(new URL('../../CONTENT-GUIDE.md', import.meta.url), 'utf8')
    const listed = [...guide.matchAll(/^\d+\. (.+)$/gm)].map((m) => m[1])
    expect(listed).toEqual([...PROMPT_QUESTIONS])
  })
})
