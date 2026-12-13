// Fails the build if the main script outgrows its budget. Runs at the end of `npm run build`.
// The budget is for what every visitor downloads before they can swipe: the entry script,
// gzipped. Sign-in (Firebase) loads on demand and isn't counted.
import { readFileSync, readdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const BUDGET = 100_000 // bytes, gzipped
const html = readFileSync('dist/index.html', 'utf8')
const entry = html.match(/<script[^>]+src="\.?\/?(assets\/index-[\w-]+\.js)"/)?.[1]
if (!entry) {
  console.error('check-size: no entry script found in dist/index.html')
  process.exit(1)
}
const size = gzipSync(readFileSync(`dist/${entry}`)).length
const fonts = readdirSync('dist/assets').filter((f) => f.endsWith('.woff2'))
const fontBytes = fonts.reduce((sum, f) => sum + readFileSync(`dist/assets/${f}`).length, 0)
const kb = (n) => `${(n / 1000).toFixed(1)} kB`
console.log(`main script: ${kb(size)} gzipped (budget ${kb(BUDGET)}); fonts: ${fonts.length} files, ${kb(fontBytes)}`)
if (size > BUDGET) {
  console.error(`check-size: the main script is ${kb(size - BUDGET)} over budget. Load rarely used pages on demand (lazyPage in src/components/lazyPage.tsx, as App.tsx does for the tabs) or drop a dependency.`)
  process.exit(1)
}
