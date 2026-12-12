// Adds buildings from a spreadsheet (exported as CSV) to src/data/buildings.json.
//   npm run import-buildings -- buildings.csv                           says what it would do
//   npm run import-buildings -- buildings.csv --write                   does it
//   npm run import-buildings -- buildings.csv --write --retire-samples  and takes the sample buildings out
// IMPORTING.md explains the spreadsheet. The rules are in src/data/importBuildings.ts.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { registerNewIds, type IdRegistry } from '../src/data/ids.ts'
import { describeImport, formatBuildings, importBuildings, parseTable } from '../src/data/importBuildings.ts'
import type { Building } from '../src/data/schema.ts'

const path = (rel: string) => fileURLToPath(new URL(rel, import.meta.url))
const buildingsFile = path('../src/data/buildings.json')
const idsFile = path('../src/data/building-ids.json')

const args = process.argv.slice(2)
const flags = new Set(args.filter((a) => a.startsWith('--')))
const [sheet, ...extra] = args.filter((a) => !a.startsWith('--'))
const known = ['--write', '--retire-samples']
const unknown = [...flags].filter((f) => !known.includes(f))
if (!sheet || extra.length || unknown.length) {
  if (unknown.length) console.error(`Unknown option: ${unknown.join(', ')}`)
  console.error('Usage: npm run import-buildings -- <spreadsheet.csv> [--write] [--retire-samples]')
  process.exit(1)
}

let text: string
try {
  text = readFileSync(sheet, 'utf8')
} catch (e) {
  console.error(`Could not read ${sheet}: ${(e as Error).message}`)
  process.exit(1)
}

const existing = JSON.parse(readFileSync(buildingsFile, 'utf8')) as Building[]
const registry = JSON.parse(readFileSync(idsFile, 'utf8')) as IdRegistry
const report = importBuildings(parseTable(text), existing, registry, {
  photoExists: (src) => existsSync(path(`../public/${src}`)),
  retireSamples: flags.has('--retire-samples'),
})

const write = flags.has('--write') && report.ok
if (write) {
  writeFileSync(buildingsFile, formatBuildings(report.buildings))
  const ids = registerNewIds(report.buildings.map((b) => b.id), registry)
  for (const id of report.retired) ids[id] = 'retired'
  writeFileSync(idsFile, JSON.stringify(ids, null, 2) + '\n')
}

console.log(describeImport(report, write).join('\n'))
if (report.tableProblems.length || report.problems.length) process.exit(1)
if (write) console.log('\nWrote src/data/buildings.json and src/data/building-ids.json. Next: npm run check-data, then npm test.')
else if (report.ok) console.log(`\nNothing was changed. To make these changes, run it again with --write${flags.has('--write') ? '' : ' at the end'}.`)
