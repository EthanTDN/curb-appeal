// Renders public/icon.svg to the PNG app icons. Run: npm run icons
// (Only needed after editing icon.svg; the PNGs are committed.)
import { readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const svg = readFileSync('public/icon.svg', 'utf8')
const background = svg.match(/<rect width="512" height="512" fill="(#[0-9A-Fa-f]{6})"/)?.[1] ?? '#009900'
const browser = await chromium.launch()
// The maskable icon keeps the drawing inside the middle 80%, which phones never crop.
for (const [name, size, pad] of [['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['icon-maskable-512.png', 512, 0.1]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  const inner = Math.round(size * (1 - 2 * pad))
  await page.setContent(
    `<html><body style="margin:0;background:${background};display:grid;place-items:center;width:${size}px;height:${size}px">` +
      `<div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body></html>`,
  )
  await page.screenshot({ path: `public/${name}` })
  await page.close()
}
await browser.close()
console.log('icons written to public/')
