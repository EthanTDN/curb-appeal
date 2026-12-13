// The leaderboard's number one as a share image: "This week's most approved". Same canvas
// machinery as the match image (shareCard.ts): a pure layout, tested without a canvas, then
// drawn. It shows one building and its approvals, never a denial and never another building.
import type { Building } from '../data/schema'
import { COLOR, FONT, LAND_USE_COLOR } from '../theme'
import { BRAND, CARD, DISPLAY, INK, INK_SOFT, PAPER, SHARE_H, SHARE_W, TEXT, renderShareImage, wrapText, type Measure, type Op } from './shareCard'

export interface TopBuilding {
  building: Building
  approvals: number
  /** "This week's most approved" */
  heading: string
  /** "Dec 7 – 13"; empty for all time. */
  dates: string
}

const PAD = 72
const CONDENSED = FONT.condensed

/** Everything to draw, top to bottom. */
export function topCardLayout(top: TopBuilding, measure: Measure): Op[] {
  const b = top.building
  const card = { x: PAD, y: 150, w: SHARE_W - PAD * 2, h: 1060 }
  const art = { x: card.x, y: card.y, w: card.w, h: 500 }
  const left = card.x + 48
  const nameFont = `400 88px ${DISPLAY}`
  const nameLines = wrapText((t) => measure(t, nameFont), b.name, card.w - 96).slice(0, 2)
  const ops: Op[] = [
    { kind: 'rect', x: 0, y: 0, w: SHARE_W, h: SHARE_H, fill: PAPER },
    { kind: 'text', text: 'Curb Appeal', x: PAD, y: 104, font: `400 60px ${DISPLAY}`, fill: BRAND },
  ]
  if (top.dates) ops.push({ kind: 'text', text: top.dates, x: SHARE_W - PAD, y: 100, font: `700 40px ${TEXT}`, fill: INK, align: 'right' })
  ops.push(
    // card with a hard shadow, like the app
    { kind: 'rect', x: card.x, y: card.y + 14, w: card.w, h: card.h, fill: INK },
    { kind: 'rect', x: card.x - 6, y: card.y - 6, w: card.w + 12, h: card.h + 12, fill: INK },
    { kind: 'rect', x: card.x, y: card.y, w: card.w, h: card.h, fill: CARD },
    { kind: 'rect', x: art.x, y: art.y, w: art.w, h: art.h, fill: LAND_USE_COLOR[b.landUse] },
    { kind: 'image', ...art },
    { kind: 'rect', x: art.x, y: art.y + art.h, w: art.w, h: 6, fill: INK },
    { kind: 'text', text: 'NO. 1', x: art.x + art.w / 2, y: art.y + art.h / 2 + 48, font: `700 150px ${CONDENSED}`, fill: COLOR.green, align: 'center', rotate: -0.22, stamp: true },
    { kind: 'text', text: top.heading, x: left, y: art.y + art.h + 88, font: `600 44px ${TEXT}`, fill: INK_SOFT },
  )
  const nameTop = art.y + art.h + 190
  nameLines.forEach((line, i) => ops.push({ kind: 'text', text: line, x: left, y: nameTop + i * 96, font: nameFont, fill: INK }))
  ops.push({ kind: 'text', text: b.neighborhood, x: left, y: nameTop + (nameLines.length - 1) * 96 + 70, font: `600 42px ${TEXT}`, fill: INK_SOFT })

  // The count, big, along the bottom of the card.
  const count = top.approvals.toLocaleString('en-US')
  const countFont = `700 132px ${CONDENSED}`
  const countY = card.y + card.h - 44
  ops.push(
    { kind: 'text', text: count, x: left, y: countY, font: countFont, fill: BRAND },
    { kind: 'text', text: top.approvals === 1 ? 'approval' : 'approvals', x: left + measure(count, countFont) + 22, y: countY, font: `600 48px ${TEXT}`, fill: INK },
    { kind: 'text', text: 'Swipe on San Diego buildings', x: SHARE_W / 2, y: SHARE_H - 62, font: `600 38px ${TEXT}`, fill: INK_SOFT, align: 'center' },
  )
  return ops
}

/** The image as a PNG, using the building's drawing (an <svg> on screen). Browser only. */
export function makeTopImage(top: TopBuilding, facade: SVGSVGElement | null): Promise<Blob> {
  return renderShareImage((measure) => topCardLayout(top, measure), facade)
}
