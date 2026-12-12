// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COLOR, FONT, LAND_USE_COLOR } from './theme'

// The palette is declared twice: as CSS variables for the page and in theme.ts for the
// drawings and share images. These tests keep the two copies the same.
const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
const cssVar = (name: string) => css.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim().toLowerCase()
const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)

describe('theme', () => {
  it('has the same colours as the stylesheet', () => {
    for (const [name, value] of Object.entries(COLOR)) {
      expect(cssVar(kebab(name)), `--${kebab(name)}`).toBe(value.toLowerCase())
    }
  })

  it('has the same land-use colours as the stylesheet', () => {
    for (const [name, value] of Object.entries(LAND_USE_COLOR)) {
      expect(cssVar(name), `--${name}`).toBe(value.toLowerCase())
    }
  })

  it('names the same typefaces as the stylesheet', () => {
    const family = (stack: string) => stack.split(',')[0].replace(/["']/g, '').trim()
    expect(family(cssVar('display') ?? '')).toBe(family(FONT.display).toLowerCase())
    expect(family(cssVar('text') ?? '')).toBe(family(FONT.text).toLowerCase())
    expect(family(cssVar('cond') ?? '')).toBe(family(FONT.condensed).toLowerCase())
    expect(family(cssVar('hand') ?? '')).toBe(family(FONT.hand).toLowerCase())
  })

  it('declares a font face for every family it uses', () => {
    const faces = readFileSync(new URL('./fonts.css', import.meta.url), 'utf8')
    for (const stack of Object.values(FONT)) {
      const name = stack.split(',')[0].replace(/"/g, '')
      expect(faces, name).toContain(`font-family: '${name}'`)
    }
  })
})
