// The player's dating profile as a share image. Same canvas machinery as the match image
// (shareCard.ts): a pure layout, tested without a canvas, then drawn.
import { findAnswer, findPrompt } from '../data/profilePrompts'
import { LAND_USE_LABEL } from '../data/schema'
import { displayName, lookingForTags, type PlayerProfile } from '../game/profile'
import { CONCRETE, DISPLAY, INK, INK_SOFT, SERIF, SHARE_H, SHARE_W, WALL, renderShareImage, wrapText, type Measure, type Op } from './shareCard'

const PAD = 72
export const PROFILE_CARD = { x: PAD, y: 150, w: SHARE_W - PAD * 2, h: 1060 }

/** Keeps at most `max` lines, ending the last with an ellipsis if anything was cut. */
function clamp(lines: string[], max: number): string[] {
  if (lines.length <= max) return lines
  const kept = lines.slice(0, max)
  kept[max - 1] = kept[max - 1].replace(/[\s,.;:]*\S*$/, '…')
  return kept
}

/**
 * Lays tags out " · "-separated, breaking lines only between tags. If they need more than
 * `maxLines`, the last line ends with "+N more".
 */
export function packTags(tags: string[], fits: (line: string) => boolean, maxLines: number): string[] {
  const lines: string[][] = [[]]
  for (const t of tags) {
    const current = lines[lines.length - 1]
    if (!current.length || fits([...current, t].join(' · '))) current.push(t)
    else lines.push([t])
  }
  if (lines.length <= maxLines) return lines.map((l) => l.join(' · '))
  const kept = lines.slice(0, maxLines)
  const last = kept[maxLines - 1]
  let shown = kept.flat().length
  const more = () => ` +${tags.length - shown} more`
  while (last.length > 1 && !fits(last.join(' · ') + more())) {
    last.pop()
    shown--
  }
  return kept.map((l, i) => l.join(' · ') + (i === maxLines - 1 ? more() : ''))
}

export function profileCardLayout(p: PlayerProfile, measure: Measure): Op[] {
  const card = PROFILE_CARD
  const inner = { x: card.x + 44, w: card.w - 88 }
  const avatar = { x: inner.x, y: card.y + 44, w: 200, h: 200 }
  const nameX = avatar.x + avatar.w + 36
  const nameW = card.x + card.w - 44 - nameX
  const nameFont = `900 84px ${DISPLAY}`
  const nameLines = clamp(wrapText((t) => measure(t, nameFont, 'extra-condensed'), displayName(p), nameW), 2)

  const ops: Op[] = [
    { kind: 'rect', x: 0, y: 0, w: SHARE_W, h: SHARE_H, fill: CONCRETE },
    { kind: 'text', text: 'Curb Appeal', x: PAD, y: 104, font: `900 64px ${DISPLAY}`, fill: INK, stretch: 'extra-condensed' },
    { kind: 'text', text: 'Dating profile', x: SHARE_W - PAD, y: 98, font: `700 40px ${DISPLAY}`, fill: INK, align: 'right' },
    // card with a hard shadow, like the app
    { kind: 'rect', x: card.x, y: card.y + 14, w: card.w, h: card.h, fill: INK },
    { kind: 'rect', x: card.x - 6, y: card.y - 6, w: card.w + 12, h: card.h + 12, fill: INK },
    { kind: 'rect', x: card.x, y: card.y, w: card.w, h: card.h, fill: WALL },
    { kind: 'image', ...avatar },
    { kind: 'text', text: 'Looking for love in San Diego', x: nameX, y: card.y + 84, font: `700 30px ${DISPLAY}`, fill: INK_SOFT },
  ]
  nameLines.forEach((line, i) => {
    ops.push({ kind: 'text', text: line, x: nameX, y: card.y + 168 + i * 80, font: nameFont, fill: INK, stretch: 'extra-condensed' })
  })
  let y = avatar.y + avatar.h + 36
  ops.push({ kind: 'rect', x: inner.x, y, w: inner.w, h: 4, fill: INK })
  y += 34

  // the three prompts, each in a white box with an ink border
  const qFont = `700 30px ${DISPLAY}`
  const aFont = `400 40px ${SERIF}`
  for (const a of p.answers) {
    const question = findPrompt(a.prompt)?.question ?? ''
    const answer = findAnswer(a.prompt, a.answer)?.text ?? ''
    const lines = clamp(wrapText((t) => measure(t, aFont), answer, inner.w - 48), 2)
    const h = 44 + 52 + (lines.length - 1) * 48 + 22
    ops.push({ kind: 'rect', x: inner.x - 3, y: y - 3, w: inner.w + 6, h: h + 6, fill: INK })
    ops.push({ kind: 'rect', x: inner.x, y, w: inner.w, h, fill: '#FFFFFF' })
    ops.push({ kind: 'text', text: question, x: inner.x + 24, y: y + 44, font: qFont, fill: INK_SOFT })
    lines.forEach((line, i) => ops.push({ kind: 'text', text: line, x: inner.x + 24, y: y + 96 + i * 48, font: aFont, fill: INK }))
    y += h + 16
  }

  // what they're looking for
  const tags = lookingForTags(p.lookingFor, LAND_USE_LABEL)
  const tagFont = `700 38px ${DISPLAY}`
  const tagLines = tags.length ? packTags(tags, (line) => measure(line, tagFont) <= inner.w, 3) : ['Open to anything']
  ops.push({ kind: 'text', text: 'Looking for', x: inner.x, y: y + 40, font: qFont, fill: INK_SOFT })
  tagLines.forEach((line, i) => ops.push({ kind: 'text', text: line, x: inner.x, y: y + 90 + i * 48, font: tagFont, fill: INK }))

  ops.push({ kind: 'text', text: 'Swipe on San Diego buildings', x: SHARE_W / 2, y: SHARE_H - 62, font: `600 38px ${DISPLAY}`, fill: INK_SOFT, align: 'center' })
  return ops
}

/** The profile image as a PNG, using the avatar <svg> on screen. Browser only. */
export function makeProfileImage(p: PlayerProfile, avatar: SVGSVGElement | null): Promise<Blob> {
  return renderShareImage((measure) => profileCardLayout(p, measure), avatar)
}
