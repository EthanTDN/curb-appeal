// Checks src/data/buildings.json and prints a summary. Run: npm run check-data
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { validateBuildings, type Building } from '../src/data/schema.ts'

const file = fileURLToPath(new URL('../src/data/buildings.json', import.meta.url))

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
const noPhotos = buildings.filter((b) => !b.photos.length && !b.placeholder)
if (noPhotos.length) console.log(`  real buildings without photos: ${noPhotos.map((b) => b.id).join(', ')}`)
