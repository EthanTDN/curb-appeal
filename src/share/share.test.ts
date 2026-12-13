import { afterEach, describe, expect, it, vi } from 'vitest'
import { LAND_USE_COLOR } from '../theme'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import { GAME_SHARE_TEXT, PROFILE_FILE_NAME, PROFILE_SHARE_TEXT, fileName, shareGame, shareLink, shareMatch, shareProfile, shareStreak, shareText, shareTop, streakShareText } from './share'
import { SHARE_H, SHARE_W, drawShareCard, shareCardLayout, wrapText, type Op } from './shareCard'

const b = raw[0] as Building
const measure = (s: string) => s.length * 50 // fake font: 50px per character
const png = () => Promise.resolve(new Blob(['png'], { type: 'image/png' }))

describe('wrapText', () => {
  it('breaks lines at the width and keeps long single words whole', () => {
    expect(wrapText(measure, 'Old Example Bank', 400)).toEqual(['Old', 'Example', 'Bank'])
    expect(wrapText(measure, 'Old Example Bank', 600)).toEqual(['Old Example', 'Bank'])
    expect(wrapText(measure, 'Supercalifragilistic', 100)).toEqual(['Supercalifragilistic'])
  })
})

describe('shareCardLayout', () => {
  const ops = shareCardLayout(b, measure)
  const texts = ops.filter((o): o is Extract<Op, { kind: 'text' }> => o.kind === 'text').map((o) => o.text)

  it('includes the building, the match, the rarity and the app name', () => {
    expect(texts).toEqual(expect.arrayContaining(["It's a match", 'Curb Appeal', 'Common', b.neighborhood, 'APPROVED']))
    expect(texts.join(' ')).toContain('Jacaranda')
  })

  it('uses the land-use color behind the illustration and stays inside the image', () => {
    expect(ops).toContainEqual(expect.objectContaining({ kind: 'rect', fill: LAND_USE_COLOR.residential }))
    for (const o of ops) {
      expect(o.x).toBeGreaterThanOrEqual(0)
      expect(o.y).toBeLessThanOrEqual(SHARE_H)
      if (o.kind !== 'text') expect(o.x + o.w).toBeLessThanOrEqual(SHARE_W)
    }
  })

  it('adds the bio under the name, cut with an ellipsis when it runs long', () => {
    expect(texts.join(' ')).toContain('5-over-1')
    const long = shareCardLayout({ ...b, bio: 'word '.repeat(200).trim() }, measure)
    const bioLines = long.filter((o) => o.kind === 'text' && o.font.startsWith('400 42px'))
    expect(bioLines.length).toBeGreaterThan(1)
    expect((bioLines.at(-1) as Extract<Op, { kind: 'text' }>).text.endsWith('…')).toBe(true)
  })

  it('wraps long names to at most two lines', () => {
    const long = shareCardLayout({ ...b, name: 'A Very Long Building Name That Keeps Going Forever' }, measure)
    const nameLines = long.filter((o) => o.kind === 'text' && o.font.startsWith('400 88px'))
    expect(nameLines.length).toBe(2)
  })
})

describe('drawShareCard', () => {
  it('draws every rect and text, and the image when there is one', () => {
    const ctx = {
      fillStyle: '', font: '', textAlign: 'left' as CanvasTextAlign,
      strokeStyle: '', lineWidth: 1,
      fillRect: vi.fn(), fillText: vi.fn(), drawImage: vi.fn(), save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(),
      strokeRect: vi.fn(), measureText: vi.fn(() => ({ width: 300 }) as TextMetrics),
    }
    const ops = shareCardLayout(b, measure)
    drawShareCard(ctx, ops, {} as CanvasImageSource)
    const stamps = ops.filter((o) => o.kind === 'text' && o.stamp).length
    expect(ctx.fillRect).toHaveBeenCalledTimes(ops.filter((o) => o.kind === 'rect').length + stamps)
    expect(ctx.strokeRect).toHaveBeenCalledTimes(stamps)
    expect(ctx.fillText).toHaveBeenCalledWith("It's a match", 0, 0)
    expect(ctx.drawImage).toHaveBeenCalledTimes(1)
  })
})

describe('shareMatch', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('uses the share sheet when the device can share files', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { canShare: () => true, share })
    expect(await shareMatch(b, png)).toBe('shared')
    const data = share.mock.calls[0][0]
    expect(data.text).toBe(shareText(b))
    expect(data.files[0].name).toBe(fileName(b))
  })

  it('puts the link to the building under the text', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { canShare: () => true, share })
    const link = 'https://curb-appeal.buildsd.org/?b=' + b.id
    await shareMatch(b, png, link)
    expect(share.mock.calls[0][0].text).toBe(`I matched with ${b.name} on Curb Appeal\n${link}`)
  })

  it("shares the leaderboard's number one with its title, name and link", async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { canShare: () => true, share })
    const link = 'https://curb-appeal.buildsd.org/?b=' + b.id
    expect(await shareTop(b, "This week's most approved", png, link)).toBe('shared')
    const data = share.mock.calls[0][0]
    expect(data.text).toBe(`This week's most approved on Curb Appeal: ${b.name}\n${link}`)
    expect(data.files[0].name).toBe(`curb-appeal-top-${b.id}.png`)
  })

  it('shares a streak milestone with the day count, its words and the game, nothing more', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { canShare: () => true, share })
    expect(await shareStreak(30, 'a whole month', png, 'https://curb-appeal.buildsd.org/')).toBe('shared')
    const data = share.mock.calls[0][0]
    expect(data.text).toBe('30 days in a row on Curb Appeal: a whole month.\nhttps://curb-appeal.buildsd.org/')
    expect(data.files[0].name).toBe('curb-appeal-streak-30.png')
    expect(streakShareText(7, 'a full week')).toBe('7 days in a row on Curb Appeal: a full week.')
  })

  it('shares a profile with its own file name and text', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { canShare: () => true, share })
    expect(await shareProfile(png)).toBe('shared')
    const data = share.mock.calls[0][0]
    expect(data.files[0].name).toBe(PROFILE_FILE_NAME)
    expect(data.text).toBe(PROFILE_SHARE_TEXT)
  })

  it('treats closing the share sheet as cancelled, not an error', async () => {
    vi.stubGlobal('navigator', { canShare: () => true, share: () => Promise.reject(Object.assign(new Error(), { name: 'AbortError' })) })
    expect(await shareMatch(b, png)).toBe('cancelled')
  })

  it('downloads the image where sharing files is not supported', async () => {
    vi.stubGlobal('navigator', {})
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    expect(await shareMatch(b, png)).toBe('downloaded')
    expect(click).toHaveBeenCalled()
  })

  it('reports failure when the image cannot be made', async () => {
    expect(await shareMatch(b, () => Promise.reject(new Error('no canvas')))).toBe('failed')
  })
})

describe('shareGame', () => {
  afterEach(() => vi.unstubAllGlobals())
  const site = 'https://curb-appeal.buildsd.org/'

  it("opens the share sheet on a phone, with a line about the game and its address", async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { share })
    expect(await shareGame(site, true)).toBe('shared')
    expect(share).toHaveBeenCalledWith({ title: 'Curb Appeal', text: GAME_SHARE_TEXT, url: site })
  })

  it('copies the address where there is no share sheet, or on a computer', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    expect(await shareGame(site, true)).toBe('copied')
    expect(await shareGame(site, false)).toBe('copied')
    expect(writeText.mock.calls).toEqual([[site], [site]])
  })

  it('reports a closed share sheet as cancelled and a missing clipboard as failed', async () => {
    vi.stubGlobal('navigator', { share: () => Promise.reject(Object.assign(new Error(), { name: 'AbortError' })) })
    expect(await shareGame(site, true)).toBe('cancelled')
    vi.stubGlobal('navigator', {})
    expect(await shareGame(site, false)).toBe('failed')
  })
})

describe('shareLink', () => {
  afterEach(() => vi.unstubAllGlobals())
  const link = 'https://curb-appeal.buildsd.org/?b=' + b.id

  it('opens the share sheet on a phone', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { share })
    expect(await shareLink(b, link, true)).toBe('shared')
    expect(share).toHaveBeenCalledWith({ title: 'Curb Appeal', text: `${b.name} on Curb Appeal`, url: link })
  })

  it('copies the link on a computer, even where there is a share sheet', async () => {
    const share = vi.fn()
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { share, clipboard: { writeText } })
    expect(await shareLink(b, link, false)).toBe('copied')
    expect(writeText).toHaveBeenCalledWith(link)
    expect(share).not.toHaveBeenCalled()
  })

  it('treats closing the share sheet as cancelled, and copies when the sheet fails', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { share: () => Promise.reject(Object.assign(new Error(), { name: 'AbortError' })), clipboard: { writeText } })
    expect(await shareLink(b, link, true)).toBe('cancelled')
    expect(writeText).not.toHaveBeenCalled()
    vi.stubGlobal('navigator', { share: () => Promise.reject(new Error('not allowed')), clipboard: { writeText } })
    expect(await shareLink(b, link, true)).toBe('copied')
  })

  it('says so when the link cannot be copied', async () => {
    vi.stubGlobal('navigator', {})
    expect(await shareLink(b, link, false)).toBe('failed')
  })
})

describe('a match with the building of the day', () => {
  const texts = (ops: Op[]) => ops.filter((o): o is Extract<Op, { kind: 'text' }> => o.kind === 'text').map((o) => o.text)

  it('says so in the text that goes with the image', () => {
    expect(shareText(b, undefined, true)).toBe(`I matched with today's building of the day, ${b.name}, on Curb Appeal`)
    expect(shareText(b, 'https://curb-appeal.test/?b=x', true)).toBe(`I matched with today's building of the day, ${b.name}, on Curb Appeal\nhttps://curb-appeal.test/?b=x`)
    // Any other match reads as before.
    expect(shareText(b)).toBe(`I matched with ${b.name} on Curb Appeal`)
  })

  it('wears its tag on the image, inside the picture, and no other match does', () => {
    const plain = shareCardLayout(b, measure)
    const day = shareCardLayout(b, measure, true)
    expect(texts(plain)).not.toContain('Building of the day')
    expect(texts(day)).toContain('Building of the day')
    // One tag: a black tab and its words, and nothing else moves.
    expect(day).toHaveLength(plain.length + 2)
    const image = day.find((o) => o.kind === 'image')!
    const tab = day[day.findIndex((o) => o.kind === 'text' && o.text === 'Building of the day') - 1]
    expect(tab.kind).toBe('rect')
    if (tab.kind !== 'rect' || image.kind !== 'image') throw new Error('unexpected layout')
    // Bottom left of the picture, as wide as its words plus padding.
    expect(tab.x).toBe(image.x)
    expect(tab.y + tab.h).toBe(image.y + image.h)
    expect(tab.w).toBe(measure('Building of the day') + 56)
  })
})
