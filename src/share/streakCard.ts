// A streak milestone as a share image: "30 days in a row: a whole month." Same canvas machinery
// as the match image (shareCard.ts): a pure layout, tested without a canvas, then drawn. It
// carries the day count, the milestone's words, the game's name and its address, and nothing
// else about the player.
import { COLOR, FONT, LAND_USE_COLOR } from '../theme'
import { BRAND, CARD, DISPLAY, INK, INK_SOFT, PAPER, SHARE_H, SHARE_W, TEXT, renderShareImage, wrapText, type Measure, type Op } from './shareCard'

export interface StreakShare {
  days: number
  /** The milestone's words, as streakMilestone() gives them: "a whole month". */
  words: string
  /** Where the game lives, shown along the bottom: "curb-appeal.buildsd.org". Empty leaves it out. */
  address: string
}

const PAD = 72
/** The flame's drawing is 12 wide by 14 tall, the same shape as the one beside the streak in the app. */
const FLAME = { w: 300, h: 350 }
const FLAME_PATH = 'M6 .8c.4 2.3 2 3.4 3.2 5A4.6 4.6 0 0 1 6 13.2a4.6 4.6 0 0 1-3.2-7.9c.2 1.3.8 2 1.6 2.4C4 5.5 4.6 2.6 6 .8Z'

/** "a whole month" → "A whole month." */
export function milestoneSentence(words: string): string {
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}.`
}

/** Everything to draw, top to bottom. */
export function streakCardLayout(s: StreakShare, measure: Measure): Op[] {
  const card = { x: PAD, y: 150, w: SHARE_W - PAD * 2, h: 1060 }
  const band = { x: card.x, y: card.y, w: card.w, h: 520 }
  const left = card.x + 48
  const ops: Op[] = [
    { kind: 'rect', x: 0, y: 0, w: SHARE_W, h: SHARE_H, fill: PAPER },
    { kind: 'text', text: 'Curb Appeal', x: PAD, y: 104, font: `400 60px ${DISPLAY}`, fill: BRAND },
    { kind: 'text', text: 'Daily streak', x: SHARE_W - PAD, y: 100, font: `700 40px ${TEXT}`, fill: INK, align: 'right' },
    // card with a hard shadow, like the app
    { kind: 'rect', x: card.x, y: card.y + 14, w: card.w, h: card.h, fill: INK },
    { kind: 'rect', x: card.x - 6, y: card.y - 6, w: card.w + 12, h: card.h + 12, fill: INK },
    { kind: 'rect', x: card.x, y: card.y, w: card.w, h: card.h, fill: CARD },
    { kind: 'rect', x: band.x, y: band.y, w: band.w, h: band.h, fill: COLOR.flame },
    { kind: 'image', x: band.x + (band.w - FLAME.w) / 2, y: band.y + (band.h - FLAME.h) / 2, w: FLAME.w, h: FLAME.h },
    { kind: 'rect', x: band.x, y: band.y + band.h, w: band.w, h: 6, fill: INK },
  ]

  // The count, big, with "days in a row" beside it.
  const count = s.days.toLocaleString('en-US')
  const countFont = `700 250px ${FONT.condensed}`
  // Placed so the count and the words sit in the middle of the card's lower half.
  const countY = band.y + band.h + 275
  ops.push(
    { kind: 'text', text: count, x: left, y: countY, font: countFont, fill: BRAND },
    { kind: 'text', text: 'days in a row', x: left + measure(count, countFont) + 24, y: countY, font: `600 56px ${TEXT}`, fill: INK },
  )

  // The milestone's words, at most two lines, inside the card.
  const wordsFont = `400 96px ${DISPLAY}`
  const lines = wrapText((t) => measure(t, wordsFont), milestoneSentence(s.words), card.w - 96).slice(0, 2)
  lines.forEach((line, i) => ops.push({ kind: 'text', text: line, x: left, y: countY + 150 + i * 100, font: wordsFont, fill: INK }))

  if (s.address) ops.push({ kind: 'text', text: s.address, x: SHARE_W / 2, y: SHARE_H - 62, font: `600 38px ${TEXT}`, fill: INK_SOFT, align: 'center' })
  return ops
}

/** The flame in BuildSD's yellow with an ink outline and a cream core, ready to be turned into an image. */
function flameSvg(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 12 14')
  const flame = (fill: string, transform?: string) => {
    const path = document.createElementNS(ns, 'path')
    path.setAttribute('d', FLAME_PATH)
    path.setAttribute('fill', fill)
    if (transform) path.setAttribute('transform', transform)
    else {
      path.setAttribute('stroke', COLOR.ink)
      path.setAttribute('stroke-width', '0.6')
      path.setAttribute('stroke-linejoin', 'round')
    }
    svg.appendChild(path)
  }
  flame(LAND_USE_COLOR.residential)
  // The same shape at half size, sitting on the flame's base.
  flame(COLOR.card, 'translate(6 13.2) scale(0.5) translate(-6 -13.2)')
  return svg
}

/** The image as a PNG. Browser only. */
export function makeStreakImage(s: StreakShare): Promise<Blob> {
  return renderShareImage((measure) => streakCardLayout(s, measure), flameSvg())
}
