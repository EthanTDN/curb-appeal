// Checks src/data/buildings.json and prints a summary. Run: npm run check-data
// After adding a building, register its id with: npm run check-data -- --register
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { checkIds, registerNewIds, type IdRegistry } from '../src/data/ids.ts'
import { validateBuildings, type Building } from '../src/data/schema.ts'

const file = fileURLToPath(new URL('../src/data/buildings.json', import.meta.url))
const idsFile = fileURLToPath(new URL('../src/data/building-ids.json', import.meta.url))

let list: unknown
try {
  list = JSON.parse(readFileSync(file, 'utf8'))
} catch (e) {
  console.error(`Could not read buildings.json: ${(e as Error).message}`)
  process.exit(1)
}

const errors = validateBuildings(list)
if (errors.length) {
  console.error(`buildings.json has ${errors.length} problem${errors.length === 1 ? '' : 's'}:`)
  for (const e of errors) console.error(`  - ${e}`)
  process.exit(1)
}

const buildings = list as Building[]

// Ids are permanent: compare them with the list of every id that has ever shipped.
let registry: IdRegistry
try {
  registry = JSON.parse(readFileSync(idsFile, 'utf8'))
} catch (e) {
  console.error(`Could not read building-ids.json: ${(e as Error).message}`)
  process.exit(1)
}
const ids = buildings.map((b) => b.id)
if (process.argv.includes('--register')) {
  const next = registerNewIds(ids, registry)
  const added = Object.keys(next).filter((id) => registry[id] === undefined)
  if (added.length) {
    writeFileSync(idsFile, JSON.stringify(next, null, 2) + '\n')
    console.log(`Registered ${added.length} new id${added.length === 1 ? '' : 's'}: ${added.join(', ')}`)
  }
  registry = next
}
const idErrors = checkIds(ids, registry)
if (idErrors.length) {
  console.error(`Building ids have ${idErrors.length} problem${idErrors.length === 1 ? '' : 's'}:`)
  for (const e of idErrors) console.error(`  - ${e}`)
  process.exit(1)
}
const count = (key: keyof Building) =>
  Object.entries(
    buildings.reduce<Record<string, number>>((acc, b) => ({ ...acc, [String(b[key])]: (acc[String(b[key])] ?? 0) + 1 }), {}),
  )
    .map(([k, n]) => `${k} ${n}`)
    .join(', ')

const samples = buildings.filter((b) => b.placeholder).length
console.log(`buildings.json is valid: ${buildings.length} buildings (${samples} samples, ${buildings.length - samples} real)`)
console.log(`  rarity:   ${count('rarity')}`)
console.log(`  land use: ${count('landUse')}`)
console.log(`  status:   ${count('status')}`)
const retired = Object.values(registry).filter((s) => s === 'retired').length
console.log(`  ids:      ${ids.length} active, ${retired} retired`)
const noPhotos = buildings.filter((b) => !b.photos.length && !b.placeholder)
if (noPhotos.length) {
  const shown = noPhotos.slice(0, 8).map((b) => b.id).join(', ')
  console.log(`  no photo yet: ${noPhotos.length} real building${noPhotos.length === 1 ? '' : 's'} (${shown}${noPhotos.length > 8 ? ', …' : ''})`)
}
