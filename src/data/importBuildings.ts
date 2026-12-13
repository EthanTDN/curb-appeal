// Turns a spreadsheet of buildings, exported as CSV, into entries for buildings.json.
// Everything here is pure, so it is unit tested; scripts/import-buildings.ts reads and writes
// the files. IMPORTING.md explains the spreadsheet to the people filling it in.
//
// The import never fills in a fact. A cell it can't read as written is a problem to fix in the
// spreadsheet, and a row only goes in once a person has put something in its "checked" column.
import type { IdRegistry } from './ids.ts'
import { LAND_USES, RARITIES, STATUSES, validateBuilding, type Building, type BuildingStats, type Photo, type Prompt } from './schema.ts'

/** The ten questions a building's profile can answer (CONTENT-GUIDE.md). */
export const PROMPT_QUESTIONS = [
  'My love language',
  'Looking for',
  'Green flags',
  'Dealbreaker',
  'Two truths and a lie',
  'My most irrational fear',
  "We'll get along if",
  'Typical Sunday',
  'The way to my heart is',
  "I'm weirdly proud of",
] as const

/** The spreadsheet's columns, in the order the template (buildings-template.csv) has them. */
export const COLUMNS = [
  'checked', 'id', 'name', 'neighborhood', 'address', 'land use', 'status', 'rarity',
  'stories', 'height ft', 'homes', 'affordable homes', 'commercial sq ft', 'parking spaces', 'year',
  'architect', 'developer', 'article url', 'bio',
  'prompt 1', 'answer 1', 'prompt 2', 'answer 2', 'prompt 3', 'answer 3',
  'photo 1', 'photo 1 alt', 'photo 1 credit', 'photo 2', 'photo 2 alt', 'photo 2 credit', 'photo 3', 'photo 3 alt', 'photo 3 credit',
] as const
export type Column = (typeof COLUMNS)[number]

/** Columns a spreadsheet can't do without. The rest may be left out entirely. */
const REQUIRED_COLUMNS: Column[] = ['checked', 'name', 'neighborhood', 'address', 'land use', 'status', 'stories', 'article url', 'bio', 'prompt 1', 'answer 1', 'prompt 2', 'answer 2']

/** "Land use", "landUse" and "land_use" are the same column. */
const key = (heading: string) => heading.toLowerCase().replace(/[^a-z0-9]/g, '')
const COLUMN_BY_KEY = new Map<string, Column>(COLUMNS.map((c) => [key(c), c]))
for (const [alias, column] of Object.entries<Column>({
  height: 'height ft', heightfeet: 'height ft', parking: 'parking spaces', affordable: 'affordable homes',
  commercialsquarefeet: 'commercial sq ft', url: 'article url', article: 'article url', buildsdarticle: 'article url',
  photo: 'photo 1', photoalt: 'photo 1 alt', photocredit: 'photo 1 credit', type: 'land use',
})) COLUMN_BY_KEY.set(alias, column)

/**
 * Reads CSV as spreadsheets export it: quoted cells may hold commas, line breaks and doubled
 * quotes. Tab-separated text (a paste from a spreadsheet) and semicolons (Excel in some
 * countries) work too. Returns every line as a list of cells, the heading line first.
 */
export function parseTable(text: string): string[][] {
  const src = text.replace(/^﻿/, '')
  const firstLine = src.slice(0, Math.max(0, src.search(/\r|\n|$/)))
  const delimiter = firstLine.includes('\t') ? '\t' : !firstLine.includes(',') && firstLine.includes(';') ? ';' : ','
  const lines: string[][] = []
  let line: string[] = []
  let cell = ''
  let quoted = false
  const endLine = () => {
    line.push(cell)
    lines.push(line)
    line = []
    cell = ''
  }
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch !== '"') cell += ch
      else if (src[i + 1] === '"') cell += src[++i]
      else quoted = false
    } else if (ch === '"' && cell === '') quoted = true
    else if (ch === delimiter) {
      line.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      endLine()
    } else cell += ch
  }
  if (cell !== '' || line.length) endLine()
  return lines
}

/** An id made from a building's name: "The Example on Fifth" becomes "the-example-on-fifth". */
export function idFromName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export interface RowProblems {
  /** The row's number in the spreadsheet; the headings are row 1. */
  row: number
  name: string
  messages: string[]
}

export interface ImportReport {
  /** Problems with the spreadsheet as a whole, like a missing column. */
  tableProblems: string[]
  /** Rows marked as checked that can't go in as they are. Any of these stops the import. */
  problems: RowProblems[]
  /** Rows nobody has marked as checked yet. They are left out, and that's fine. */
  unchecked: { row: number; name: string }[]
  /** Headings the import doesn't use (notes columns, or a misspelt heading). */
  ignoredColumns: string[]
  added: Building[]
  updated: Building[]
  /** Checked rows that match what's already in the game. */
  unchanged: number
  /** Rows with an empty rarity, which go in as common. */
  defaultedRarity: number
  /** Real buildings in the game that this spreadsheet doesn't mention. They are left alone. */
  notInSheet: string[]
  /** Sample buildings still in the game after this import. */
  samples: string[]
  /** Sample buildings this import takes out (`retireSamples`). Their ids must be marked retired. */
  retired: string[]
  /** The whole list after the import. Only use it when `ok` is true. */
  buildings: Building[]
  /** Nothing stops this import, and it changes something. */
  ok: boolean
}

export interface ImportOptions {
  /** Says whether a photo file like "photos/x.jpg" exists in public/. Leave out to skip the check. */
  photoExists?: (src: string) => boolean
  /** Take the made-up sample buildings out of the game. */
  retireSamples?: boolean
}

const UNCHECKED = /^(no|n|false|0)?$/i
const squash = (s: string) => s.replace(/\s+/g, ' ').trim()
const sameText = (a: string, b: string) => squash(a).toLowerCase() === squash(b).toLowerCase()
const oneOf = (list: readonly string[]) => list.join(', ')

/** One row of the spreadsheet as a building, or what's wrong with it. */
function readRow(cell: (c: Column) => string, options: ImportOptions): { building: Building; explicitId: boolean; defaultedRarity: boolean; messages: string[] } {
  const messages: string[] = []
  const text = (c: Column) => squash(cell(c))

  const explicitId = text('id') !== ''
  const id = explicitId ? text('id') : idFromName(text('name'))

  const choice = <T extends string>(c: Column, list: readonly T[], also: Record<string, T> = {}): T | undefined => {
    const raw = text(c)
    const value = raw.toLowerCase().replace(/[\s_]+/g, '-')
    const found = list.find((x) => x === value) ?? also[value]
    if (!found && raw !== '') messages.push(`${c} must be one of: ${oneOf(list)} (found "${raw}")`)
    return found
  }
  const count = (c: Column): number | undefined => {
    const raw = text(c)
    if (raw === '') return undefined
    if (!/^(\d{1,3}(,\d{3})+|\d+)$/.test(raw)) {
      messages.push(`${c} must be a whole number with no units (found "${raw}")`)
      return undefined
    }
    return Number(raw.replace(/,/g, ''))
  }

  const landUse = choice('land use', LAND_USES, { mixed: 'mixed-use', 'mixed-use-development': 'mixed-use', 'health-care': 'healthcare' })
  const status = choice('status', STATUSES, { completed: 'complete', 'in-construction': 'under-construction' })
  const defaultedRarity = text('rarity') === ''
  const rarity = defaultedRarity ? 'common' : choice('rarity', RARITIES)

  const stats: Partial<BuildingStats> = {}
  const statColumns: [keyof BuildingStats, Column][] = [
    ['stories', 'stories'], ['heightFt', 'height ft'], ['homes', 'homes'], ['affordableHomes', 'affordable homes'],
    ['commercialSqft', 'commercial sq ft'], ['parkingSpaces', 'parking spaces'], ['year', 'year'],
  ]
  for (const [field, column] of statColumns) {
    const n = count(column)
    if (n !== undefined) stats[field] = n
  }
  if (stats.year !== undefined && (stats.year < 1700 || stats.year > 2100)) messages.push(`year must be a four-digit year (found "${text('year')}")`)

  const prompts: Prompt[] = []
  const before = messages.length
  for (const n of [1, 2, 3] as const) {
    const question = text(`prompt ${n}`)
    const answer = text(`answer ${n}`)
    if (!question && !answer) continue
    if (!question || !answer) {
      messages.push(`prompt ${n} needs both a question and an answer`)
      continue
    }
    const letters = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '')
    const known = PROMPT_QUESTIONS.find((q) => letters(q) === letters(question))
    if (!known) messages.push(`prompt ${n} must be one of the ten questions in CONTENT-GUIDE.md (found "${question}")`)
    else if (prompts.some((p) => p.question === known)) messages.push(`prompt ${n} repeats the question "${known}"`)
    else prompts.push({ question: known, answer })
  }

  // A prompt with a problem of its own already explains why there are too few.
  const promptProblem = messages.length > before

  const photos: Photo[] = []
  for (const n of [1, 2, 3] as const) {
    const given = text(`photo ${n}`)
    const alt = text(`photo ${n} alt`)
    const credit = text(`photo ${n} credit`)
    if (!given) {
      if (alt || credit) messages.push(`photo ${n} has a description or credit but no file`)
      continue
    }
    const src = /^https?:\/\//i.test(given) ? given : given.replace(/^\/+/, '').replace(/^public\//, '')
    if (/^http:\/\//i.test(src)) messages.push(`photo ${n} must be an https address`)
    else if (!/^https:\/\//i.test(src)) {
      if (!/^photos\/[\w.-]+\.(jpe?g|webp|png|avif)$/i.test(src)) messages.push(`photo ${n} must be a file in public/photos/, like "photos/the-example.jpg", or an https address (found "${given}")`)
      else if (options.photoExists && !options.photoExists(src)) messages.push(`photo ${n}: there is no file at public/${src}`)
    }
    if (!alt) messages.push(`photo ${n} needs a description of the picture in "photo ${n} alt"`)
    if (!credit) messages.push(`photo ${n} needs a credit: who took it or owns it`)
    photos.push({ src, alt, credit })
  }

  const articleUrl = text('article url')
  if (/^https?:\/\/([\w-]+\.)*example\.(com|org|net)(\/|$)/i.test(articleUrl)) messages.push("article url is still the template's example address; link the BuildSD story")

  // Field order matches the hand-written entries in buildings.json.
  const building = {
    id,
    name: text('name'),
    neighborhood: text('neighborhood'),
    address: text('address'),
    landUse,
    status,
    stats,
    ...(text('architect') ? { architect: text('architect') } : {}),
    ...(text('developer') ? { developer: text('developer') } : {}),
    photos,
    articleUrl,
    bio: text('bio'),
    prompts,
    rarity,
  } as Building

  if (!text('land use')) messages.push(`land use is required: ${oneOf(LAND_USES)}`)
  if (!text('status')) messages.push(`status is required: ${oneOf(STATUSES)}`)
  // The game's own rules for a building. Skip what was already reported in the spreadsheet's words.
  const mine = (m: string) => /^(landUse|status|rarity) must be|^stats\.\w+ must be a whole number if given|^photos\[|^prompts\[/.test(m)
  for (const raw of validateBuilding(building)) {
    const m = raw.replace(/^[^:]*: /, '')
    if (mine(m)) continue
    if (m.startsWith('id must be')) {
      if (explicitId) messages.push(`id must be lowercase letters, digits and dashes (found "${id}")`)
      else if (building.name) messages.push("can't make an id from this name. Put one in the id column: lowercase letters, digits and dashes.")
      // With no name at all, "name is required" says it.
    } else if (m === 'at least 2 prompts are required') {
      if (!promptProblem) messages.push('needs at least 2 prompts, each with an answer')
    } else if (m.startsWith('stats.stories must be') && text('stories') && stats.stories === undefined) {
      // Already reported as not a whole number.
    } else if (m === 'bio must be 280 characters or fewer') messages.push(`bio must be 280 characters or fewer (it is ${building.bio.length})`)
    else messages.push(m.replace(/^stats\.stories must be.*/, text('stories') ? `stories must be at least 1 (found "${text('stories')}")` : 'stories is required')
      .replace('stats.affordableHomes cannot exceed stats.homes', 'affordable homes cannot be more than homes')
      .replace('articleUrl must be a web address', 'article url is required: the web address of the BuildSD story'))
  }
  return { building, explicitId, defaultedRarity, messages: [...new Set(messages)] }
}

/**
 * Works out what a spreadsheet would change. `table` is from parseTable; `existing` is the
 * current buildings.json and `registry` is building-ids.json.
 */
export function importBuildings(table: string[][], existing: readonly Building[], registry: IdRegistry, options: ImportOptions = {}): ImportReport {
  const report: ImportReport = {
    tableProblems: [], problems: [], unchecked: [], ignoredColumns: [], added: [], updated: [], unchanged: 0,
    defaultedRarity: 0, notInSheet: [], samples: [], retired: [], buildings: [...existing], ok: false,
  }
  const [headings = [], ...rows] = table
  const columnAt = new Map<Column, number>()
  headings.forEach((heading, i) => {
    const column = COLUMN_BY_KEY.get(key(heading))
    if (!column) {
      if (heading.trim()) report.ignoredColumns.push(heading.trim())
    } else if (columnAt.has(column)) report.tableProblems.push(`Two columns are both "${column}". Remove or rename one.`)
    else columnAt.set(column, i)
  })
  const missing = REQUIRED_COLUMNS.filter((c) => !columnAt.has(c))
  if (missing.length) report.tableProblems.push(`The first row must have these column headings, and they are missing: ${missing.join(', ')}.`)
  if (report.tableProblems.length) return report

  const byId = new Map(existing.map((b) => [b.id, b]))
  const rowOfId = new Map<string, number>()
  const result = new Map(byId)
  const inSheet = new Set<string>()

  rows.forEach((cells, i) => {
    const row = i + 2
    const cell = (c: Column) => cells[columnAt.get(c) ?? -1] ?? ''
    if (cells.every((c) => !c.trim())) return
    const name = squash(cell('name')) || '(no name)'
    if (UNCHECKED.test(cell('checked').trim())) {
      // Still counts as "in the sheet", so a building waiting for a re-check isn't reported as missing.
      inSheet.add(squash(cell('id')) || idFromName(name))
      report.unchecked.push({ row, name })
      return
    }

    const { building, explicitId, defaultedRarity, messages } = readRow(cell, options)
    const { id } = building
    const current = byId.get(id)
    if (id) {
      const earlier = rowOfId.get(id)
      if (earlier !== undefined) messages.push(`has the same id "${id}" as row ${earlier}. If they are different buildings, give one its own id in the id column.`)
      else rowOfId.set(id, row)
      if (registry[id] === 'retired') messages.push(`the id "${id}" belonged to a building that was removed. Ids are never reused, so put a different id in the id column.`)
      else if (current?.placeholder) messages.push(`the id "${id}" belongs to a sample building. Put a different id in the id column.`)
      else if (!current && !explicitId) {
        // A rename would make a second copy of the building and orphan players' matches with the first.
        const twin = existing.find((b) => !b.placeholder && sameText(b.address, building.address) && sameText(b.articleUrl, building.articleUrl))
        if (twin) messages.push(`looks like "${twin.name}" under a new name (same address and article). To keep players' matches, put its id "${twin.id}" in this row's id column.`)
      }
    }
    inSheet.add(id)
    if (messages.length) {
      report.problems.push({ row, name, messages })
      return
    }
    if (defaultedRarity) report.defaultedRarity++
    if (!current) report.added.push(building)
    else if (JSON.stringify(current) === JSON.stringify(building)) report.unchanged++
    else report.updated.push(building)
    result.set(id, building)
  })

  if (options.retireSamples) {
    for (const b of existing) {
      if (!b.placeholder) continue
      result.delete(b.id)
      report.retired.push(b.id)
    }
  }
  report.buildings = [...result.values()]
  report.samples = report.buildings.filter((b) => b.placeholder).map((b) => b.id)
  report.notInSheet = existing.filter((b) => !b.placeholder && !inSheet.has(b.id)).map((b) => b.id)
  const changes = report.added.length + report.updated.length + report.retired.length
  if (changes && !report.buildings.length) report.tableProblems.push('This would leave the game with no buildings. Import some checked rows before retiring the samples.')
  report.ok = report.problems.length === 0 && report.tableProblems.length === 0 && changes > 0
  return report
}

/** The import's findings in plain words, a line each. `written` says whether the files were changed. */
export function describeImport(report: ImportReport, written: boolean): string[] {
  const lines: string[] = []
  const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
  const some = (names: string[], max = 8) => names.slice(0, max).join(', ') + (names.length > max ? `, and ${names.length - max} more` : '')

  if (report.tableProblems.length) {
    lines.push("Can't read this spreadsheet yet:", ...report.tableProblems.map((p) => `  - ${p}`))
    return lines
  }
  if (report.problems.length) {
    lines.push(`${plural(report.problems.length, 'checked row has', 'checked rows have')} problems. Fix them in the spreadsheet, export it again, and rerun:`)
    for (const p of report.problems) {
      lines.push(`  Row ${p.row}, ${p.name}:`, ...p.messages.map((m) => `    - ${m}`))
    }
    lines.push('')
  }
  const did = written ? { add: 'Added', update: 'Updated', retire: 'Took out' } : { add: 'Would add', update: 'Would update', retire: 'Would take out' }
  if (report.problems.length && (report.added.length || report.updated.length || report.retired.length)) lines.push('Once those are fixed:')
  if (report.added.length) lines.push(`${did.add} ${plural(report.added.length, 'building')}: ${some(report.added.map((b) => b.name))}.`)
  if (report.updated.length) lines.push(`${did.update} ${plural(report.updated.length, 'building')}: ${some(report.updated.map((b) => b.name))}.`)
  if (report.retired.length) lines.push(`${did.retire} ${plural(report.retired.length, 'sample building')}.`)
  if (!report.added.length && !report.updated.length && !report.retired.length && !report.problems.length) {
    lines.push(report.unchanged ? 'Nothing to change: every checked row already matches the game.' : 'Nothing to import: no row is marked as checked.')
  }
  if (report.unchanged) lines.push(`${plural(report.unchanged, 'checked row already matches', 'checked rows already match')} the game.`)
  if (report.defaultedRarity) lines.push(`${plural(report.defaultedRarity, 'row has', 'rows have')} no rarity, so ${report.defaultedRarity === 1 ? 'it goes' : 'they go'} in as common.`)
  if (report.unchecked.length) lines.push(`${plural(report.unchecked.length, 'row is', 'rows are')} waiting for a person to check ${report.unchecked.length === 1 ? 'it' : 'them'} (empty "checked" column) and ${report.unchecked.length === 1 ? 'was' : 'were'} left out: ${some(report.unchecked.map((u) => u.name))}.`)
  if (report.notInSheet.length) lines.push(`${plural(report.notInSheet.length, 'building')} in the game ${report.notInSheet.length === 1 ? "isn't" : "aren't"} in this spreadsheet and ${report.notInSheet.length === 1 ? 'was' : 'were'} left as ${report.notInSheet.length === 1 ? 'it is' : 'they are'}: ${some(report.notInSheet)}.`)
  if (report.ignoredColumns.length) lines.push(`Columns the import doesn't use: ${some(report.ignoredColumns)}.`)
  if (report.samples.length && (report.added.length || report.updated.length || report.buildings.some((b) => !b.placeholder))) {
    lines.push(`${plural(report.samples.length, 'made-up sample building is', 'made-up sample buildings are')} still in the game. Add --retire-samples to take ${report.samples.length === 1 ? 'it' : 'them'} out.`)
  }
  return lines
}

const inline = (o: object) =>
  `{ ${Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ')} }`

/** buildings.json as it is laid out by hand: one field per line, with stats, prompts and photos each on one line. */
export function formatBuildings(list: readonly Building[]): string {
  const entry = (b: Building) => {
    const lines: string[] = []
    for (const [k, v] of Object.entries(b)) {
      if (v === undefined) continue
      if (k === 'stats') lines.push(`    "stats": ${inline(v as object)}`)
      else if (k === 'photos' || k === 'prompts') {
        const items = v as object[]
        lines.push(items.length ? `    "${k}": [\n${items.map((item) => `      ${inline(item)}`).join(',\n')}\n    ]` : `    "${k}": []`)
      } else lines.push(`    ${JSON.stringify(k)}: ${JSON.stringify(v)}`)
    }
    return `  {\n${lines.join(',\n')}\n  }`
  }
  return `[\n${list.map(entry).join(',\n')}\n]\n`
}
