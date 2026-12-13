import { expect, test } from '@playwright/test'
import { SCREENS } from './screens'

// A thumb needs room. Everything a player can tap answers a touch at least 19px either side of
// its middle (a 38px target or better), whatever size it is drawn at: small controls carry an
// invisible margin that takes the touch. A link inside a sentence is the one exception.
const REACH = 19

test.describe('everything tappable is big enough for a thumb', () => {
  for (const screen of SCREENS) {
    test(screen.name, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await screen.go(page)
      const small = await page.evaluate((reach) => {
        const out: string[] = []
        const targets = document.querySelectorAll<HTMLElement>('button, a[href], select, summary, label.chip, label.choice, [role="switch"]')
        for (const el of targets) {
          const cs = getComputedStyle(el)
          if (cs.visibility === 'hidden' || cs.pointerEvents === 'none' || (el as HTMLButtonElement).disabled) continue
          if (el.closest('[aria-hidden="true"], .visually-hidden')) continue
          if (el.tagName === 'A' && el.closest('p, li')) continue // a link in a sentence
          el.scrollIntoView({ block: 'center', inline: 'center' })
          const r = el.getBoundingClientRect()
          if (r.width === 0 || r.height === 0) continue
          const x = r.left + r.width / 2
          const y = r.top + r.height / 2
          const takes = (px: number, py: number) => {
            const hit = document.elementFromPoint(px, py)
            return !!hit && (hit === el || el.contains(hit))
          }
          if (!takes(x, y)) continue // covered by something else right now (a sheet over the page)
          const misses = [
            r.height < reach * 2 && !takes(x, y - reach) && 'above',
            r.height < reach * 2 && !takes(x, y + reach) && 'below',
            r.width < reach * 2 && !takes(x - reach, y) && 'left',
            r.width < reach * 2 && !takes(x + reach, y) && 'right',
          ].filter(Boolean)
          if (misses.length) out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 2).join('.')} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24)}" ${Math.round(r.width)}x${Math.round(r.height)}: no touch ${misses.join(', ')}`)
        }
        return [...new Set(out)]
      }, REACH)
      expect(small, `${screen.name}: too small to tap comfortably`).toEqual([])
    })
  }
})
