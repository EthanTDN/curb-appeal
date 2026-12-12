import axe from 'axe-core'

/**
 * Runs axe on the rendered page and returns one readable line per problem.
 * Colour contrast is skipped here because jsdom doesn't lay out or style the page;
 * check it in a real browser instead (see LOG.md, T020).
 */
export async function axeProblems(root: Element = document.body): Promise<string[]> {
  const results = await axe.run(root, {
    rules: { 'color-contrast': { enabled: false } },
    resultTypes: ['violations'],
  })
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${v.help} at ${n.target.join(' ')}`))
}
