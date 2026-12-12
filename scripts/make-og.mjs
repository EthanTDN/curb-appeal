// Draws public/og.png, the 1200x630 picture Discord and other apps show when someone posts
// the game's link. Run: npm run og
// (Only needed after changing the look; the PNG is committed.)
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'

const font = (pkg, file) => pathToFileURL(resolve(`node_modules/@fontsource/${pkg}/files/${file}`)).href
const C = { paper: '#F2E4CB', card: '#FCF6E8', tan: '#E8D7B9', ink: '#000000', soft: '#574F42', green: '#009900', greenDeep: '#007000', deny: '#C60C30', gold: '#FDB913', teal: '#018C9B' }

// A row of windows for a tower drawing.
const windows = (x, y, cols, rows, w, h, gap, lit) =>
  Array.from({ length: rows * cols }, (_, i) => {
    const [r, c] = [Math.floor(i / cols), i % cols]
    return `<rect x="${x + c * (w + gap)}" y="${y + r * (h + gap)}" width="${w}" height="${h}" fill="${lit.includes(i) ? 'var(--use)' : C.ink}"/>`
  }).join('')

const card = (cls, use, drawing, stamp) => `
  <div class="card ${cls}" style="--use:${use}">
    <svg viewBox="0 0 300 250" preserveAspectRatio="xMidYMax slice">${drawing}</svg>
    <div class="notice"><p class="head">Notice of proposed romance</p><i></i><i style="width:62%"></i></div>
    ${stamp}
  </div>`

const tower = `<rect width="300" height="250" fill="var(--use)"/><rect x="204" y="150" width="62" height="100" fill="${C.ink}" opacity=".18"/>
  <rect x="96" y="34" width="100" height="216" fill="${C.card}"/><rect x="132" y="20" width="28" height="14" fill="${C.card}"/>
  ${windows(107, 46, 4, 12, 15, 10, 6, [2, 9, 15, 20, 30, 37, 41])}`
const hall = `<rect width="300" height="250" fill="var(--use)"/><rect x="30" y="170" width="54" height="80" fill="${C.ink}" opacity=".18"/>
  <polygon points="64,112 150,74 236,112" fill="${C.card}"/><rect x="70" y="112" width="160" height="138" fill="${C.card}"/>
  ${windows(84, 126, 6, 4, 16, 18, 8, [3, 8, 16])}`

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  @font-face { font-family: Orelega; src: url(${font('orelega-one', 'orelega-one-latin-400-normal.woff2')}); }
  @font-face { font-family: Barlow; font-weight: 600; src: url(${font('barlow', 'barlow-latin-600-normal.woff2')}); }
  @font-face { font-family: Barlow; font-weight: 700; src: url(${font('barlow', 'barlow-latin-700-normal.woff2')}); }
  @font-face { font-family: Cond; font-weight: 700; src: url(${font('barlow-condensed', 'barlow-condensed-latin-700-normal.woff2')}); }
  * { box-sizing: border-box; margin: 0; }
  body { width: 1200px; height: 630px; background: ${C.paper}; color: ${C.ink}; font-family: Barlow; font-weight: 600; position: relative; overflow: hidden; border: 10px solid ${C.ink}; }
  .words { position: absolute; left: 70px; top: 0; bottom: 0; width: 460px; display: flex; flex-direction: column; justify-content: center; gap: 22px; }
  h1 { font-family: Orelega; font-weight: 400; font-size: 122px; line-height: .92; color: ${C.greenDeep}; }
  .pitch { font-size: 40px; line-height: 1.14; font-weight: 700; }
  .from { font-size: 25px; color: ${C.soft}; }
  .card { position: absolute; width: 330px; height: 470px; background: ${C.card}; border: 7px solid ${C.ink}; border-radius: 14px; box-shadow: 0 12px 0 ${C.ink}; overflow: hidden; }
  .card svg { display: block; width: 100%; height: 300px; border-bottom: 7px solid ${C.ink}; }
  .notice { padding: 18px 22px; }
  .head { font-size: 19px; color: ${C.soft}; border-bottom: 4px solid var(--use); display: inline-block; padding-bottom: 5px; margin-bottom: 14px; }
  .notice i { display: block; height: 22px; width: 86%; background: ${C.ink}; border-radius: 4px; margin-bottom: 12px; }
  .notice i + i { height: 14px; background: ${C.tan}; }
  .back { right: 272px; top: 104px; transform: rotate(-9deg); }
  .front { right: 62px; top: 70px; transform: rotate(6deg); }
  .stamp { position: absolute; font-family: Cond; font-weight: 700; font-size: 62px; line-height: 1; letter-spacing: .02em; text-transform: uppercase; padding: 2px 14px 6px; border: 7px solid currentColor; border-radius: 9px; background: rgb(252 246 232 / .88); }
  .approved { color: ${C.green}; left: 26px; top: 104px; transform: rotate(-14deg); }
  .denied { color: ${C.deny}; left: 34px; top: 40px; transform: rotate(10deg); }
</style></head><body>
  <div class="words">
    <h1>Curb<br>Appeal</h1>
    <p class="pitch">Swipe right on San&nbsp;Diego’s buildings.</p>
    <p class="from">A dating-app parody for BuildSD readers</p>
  </div>
  ${card('back', C.teal, hall, '<span class="stamp denied">Denied</span>')}
  ${card('front', C.gold, tower, '<span class="stamp approved">Approved</span>')}
</body></html>`

// Chromium only loads local fonts for a page that is itself a local file.
const dir = mkdtempSync(join(tmpdir(), 'curb-appeal-og-'))
const file = join(dir, 'og.html')
writeFileSync(file, html)
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await page.goto(pathToFileURL(file).href)
await page.evaluate(() => document.fonts.ready.then(() => undefined))
const missing = await page.evaluate(() => ['400 40px Orelega', '700 40px Barlow', '700 40px Cond'].filter((f) => !document.fonts.check(f)))
if (missing.length) throw new Error(`fonts did not load: ${missing.join(', ')}`)
await page.screenshot({ path: 'public/og.png' })
await browser.close()
rmSync(dir, { recursive: true })
console.log('public/og.png written')
