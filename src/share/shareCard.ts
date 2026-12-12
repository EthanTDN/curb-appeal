// The "I matched with ___" image, drawn on a canvas. Layout and drawing are split so the
// layout can be unit tested without a real canvas.
import type { Building } from '../data/schema'
import { RARITY_LABEL } from '../data/schema'
import { LAND_USE_COLOR } from '../components/Facade'

export const SHARE_W = 1080
export const SHARE_H = 1350 // 4:5, shows well in Discord and on phones

export const INK = '#16233B'
export const INK_SOFT = '#4A566B'
export const WALL = '#EEF0EC'
export const CONCRETE = '#D9DCD6'
const APPROVE = '#2A7344'
export const DISPLAY = '"Archivo Variable", "Arial Narrow", sans-serif'
export const SERIF = '"Newsreader Variable", Georgia, serif'

export type Op =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; fill: string }
  | { kind: 'image'; x: number; y: number; w: number; h: number }
  | { kind: 'text'; text: string; x: number; y: number; font: string; fill: string; align?: CanvasTextAlign; stretch?: string; rotate?: number; stamp?: boolean }

/** Measures text width in a given font (and optional font-stretch keyword). */
export type Measure = (text: string, font: string, stretch?: string) => number

/** Splits text into lines that fit maxWidth, using the given measuring function. */
export function wrapText(measure: (s: string) => number, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const w of words) {
    const tryLine = line ? `${line} ${w}` : w
    if (!line || measure(tryLine) <= maxWidth) line = tryLine
    else {
      lines.push(line)
      line = w
    }
  }
  if (line) lines.push(line)
  return lines
}

/** Everything to draw, top to bottom. */
export function shareCardLayout(b: Building, measure: Measure): Op[] {
  const pad = 72
  const card = { x: pad, y: 150, w: SHARE_W - pad * 2, h: 1060 }
  const art = { x: card.x, y: card.y, w: card.w, h: 560 }
  const nameFont = `900 116px ${DISPLAY}`
  const nameLines = wrapText((t) => measure(t, nameFont, 'extra-condensed'), b.name, card.w - 96).slice(0, 2)
  const ops: Op[] = [
    { kind: 'rect', x: 0, y: 0, w: SHARE_W, h: SHARE_H, fill: CONCRETE },
    { kind: 'text', text: 'Curb Appeal', x: pad, y: 104, font: `900 64px ${DISPLAY}`, fill: INK, stretch: 'extra-condensed' },
    { kind: 'text', text: RARITY_LABEL[b.rarity], x: SHARE_W - pad, y: 98, font: `700 40px ${DISPLAY}`, fill: INK, align: 'right' },
    // card with a hard shadow, like the app
    { kind: 'rect', x: card.x, y: card.y + 14, w: card.w, h: card.h, fill: INK },
    { kind: 'rect', x: card.x - 6, y: card.y - 6, w: card.w + 12, h: card.h + 12, fill: INK },
    { kind: 'rect', x: card.x, y: card.y, w: card.w, h: card.h, fill: WALL },
    { kind: 'rect', x: art.x, y: art.y, w: art.w, h: art.h, fill: LAND_USE_COLOR[b.landUse] },
    { kind: 'image', ...art },
    { kind: 'rect', x: art.x, y: art.y + art.h, w: art.w, h: 6, fill: INK },
    { kind: 'text', text: 'Approved', x: art.x + art.w / 2, y: art.y + art.h / 2 + 40, font: `900 120px ${DISPLAY}`, fill: APPROVE, align: 'center', stretch: 'condensed', rotate: -0.22, stamp: true },
    { kind: 'text', text: "It's a match", x: card.x + 48, y: art.y + art.h + 92, font: `700 48px ${DISPLAY}`, fill: '#4A566B' },
  ]
  nameLines.forEach((line, i) => {
    ops.push({ kind: 'text', text: line, x: card.x + 48, y: art.y + art.h + 200 + i * 106, font: nameFont, fill: INK, stretch: 'extra-condensed' })
  })
  const metaY = art.y + art.h + 200 + (nameLines.length - 1) * 106 + 76
  ops.push({ kind: 'text', text: b.neighborhood, x: card.x + 48, y: metaY, font: `700 42px ${DISPLAY}`, fill: '#4A566B' })

  // the bio, as many lines as fit, ending with an ellipsis if cut short
  const bioFont = `400 42px ${SERIF}`
  const lineH = 56
  const bioTop = metaY + 84
  const room = Math.max(0, Math.floor((card.y + card.h - 20 - bioTop) / lineH) + 1)
  const bio = wrapText((t) => measure(t, bioFont), b.bio, card.w - 96)
  const shown = bio.slice(0, room)
  if (bio.length > room && shown.length) shown[shown.length - 1] = shown[shown.length - 1].replace(/[\s,.;:]*\S*$/, '…')
  shown.forEach((line, i) => ops.push({ kind: 'text', text: line, x: card.x + 48, y: bioTop + i * lineH, font: bioFont, fill: INK }))
  ops.push({ kind: 'text', text: 'Swipe on San Diego buildings', x: SHARE_W / 2, y: SHARE_H - 62, font: `600 38px ${DISPLAY}`, fill: '#4A566B', align: 'center' })
  return ops
}

export type Ctx = Pick<CanvasRenderingContext2D, 'fillRect' | 'fillText' | 'drawImage' | 'save' | 'restore' | 'translate' | 'rotate' | 'strokeRect' | 'measureText'> & {
  fillStyle: string | CanvasGradient | CanvasPattern
  strokeStyle: string | CanvasGradient | CanvasPattern
  lineWidth: number
  font: string
  textAlign: CanvasTextAlign
  fontStretch?: string
}

export function drawShareCard(ctx: Ctx, ops: Op[], image: CanvasImageSource | null): void {
  for (const op of ops) {
    if (op.kind === 'rect') {
      ctx.fillStyle = op.fill
      ctx.fillRect(op.x, op.y, op.w, op.h)
    } else if (op.kind === 'image') {
      if (image) ctx.drawImage(image, op.x, op.y, op.w, op.h)
    } else {
      ctx.save()
      ctx.fillStyle = op.fill
      ctx.font = op.font
      ctx.textAlign = op.align ?? 'left'
      if ('fontStretch' in ctx) ctx.fontStretch = op.stretch ?? 'normal'
      ctx.translate(op.x, op.y)
      if (op.rotate) ctx.rotate(op.rotate)
      if (op.stamp) {
        // rubber stamp: translucent paper behind, thick border around the word
        const w = ctx.measureText(op.text).width
        const h = parseInt(op.font.split(' ')[1], 10) * 0.8
        const left = op.align === 'center' ? -w / 2 : 0
        ctx.fillStyle = 'rgba(238, 240, 236, 0.82)'
        ctx.fillRect(left - 28, -h - 18, w + 56, h + 44)
        ctx.strokeStyle = op.fill
        ctx.lineWidth = 12
        ctx.strokeRect(left - 28, -h - 18, w + 56, h + 44)
        ctx.fillStyle = op.fill
      }
      ctx.fillText(op.text, 0, 0)
      ctx.restore()
    }
  }
}

/** Turns the facade <svg> already on screen into an image the canvas can draw. */
export function svgToImage(svg: SVGSVGElement, w: number, h: number): Promise<HTMLImageElement | null> {
  const clone = svg.cloneNode(true) as SVGSVGElement
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('width', String(w))
  clone.setAttribute('height', String(h))
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }))
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = url
  }).finally(() => setTimeout(() => URL.revokeObjectURL(url), 1000)) as Promise<HTMLImageElement | null>
}

/**
 * Draws a layout on a share-sized canvas and returns a PNG. The layout gets a measurer that uses
 * the real fonts; `art` (an <svg> on screen) is drawn where the layout's image op is. Browser only.
 */
export async function renderShareImage(
  layout: (measure: Measure) => Op[],
  art: SVGSVGElement | null,
): Promise<Blob> {
  await document.fonts?.ready
  const canvas = document.createElement('canvas')
  canvas.width = SHARE_W
  canvas.height = SHARE_H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available')
  const ops = layout((text, font, stretch) => {
    ctx.font = font
    if ('fontStretch' in ctx) (ctx as Ctx).fontStretch = stretch ?? 'normal'
    return ctx.measureText(text).width
  })
  const box = ops.find((op): op is Extract<Op, { kind: 'image' }> => op.kind === 'image')
  const image = art && box ? await svgToImage(art, box.w, box.h) : null
  drawShareCard(ctx as unknown as Ctx, ops, image)
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not create the image'))), 'image/png'),
  )
}

/** The match image as a PNG. Browser only. */
export function makeShareImage(b: Building, facade: SVGSVGElement | null): Promise<Blob> {
  return renderShareImage((measure) => shareCardLayout(b, measure), facade)
}
