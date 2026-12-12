import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'
import { SCREENS } from './screens'

const AXE = fileURLToPath(new URL('../node_modules/axe-core/axe.min.js', import.meta.url))

interface Finding {
  rule: string
  impact: string | null
  where: string[]
}

// axe in a real browser, which also measures colour contrast (the unit tests' jsdom can't).
test.describe('no accessibility problems', () => {
  for (const screen of SCREENS) {
    test(screen.name, async ({ page }) => {
      await screen.go(page)
      await page.addScriptTag({ path: AXE })
      const findings: Finding[] = await page.evaluate(async () => {
        // @ts-expect-error axe is added to the page by the script tag above
        const results = await window.axe.run(document, { resultTypes: ['violations'] })
        return results.violations.map((v: { id: string; impact: string | null; nodes: { target: string[]; any: { data?: { contrastRatio?: number } }[] }[] }) => ({
          rule: v.id,
          impact: v.impact,
          where: v.nodes.map((n) => n.target.join(' ') + (n.any[0]?.data?.contrastRatio ? ` (contrast ${n.any[0].data.contrastRatio}:1)` : '')),
        }))
      })
      expect(findings, `${screen.name} has accessibility problems`).toEqual([])
    })
  }
})
