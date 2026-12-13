import { describe, expect, it, vi } from 'vitest'
import { failedModuleUrl, onDemand, retryImport } from './retryImport'

const ORIGIN = 'http://localhost:4173'
const FILE = `${ORIGIN}/assets/YouPage-abc123.js`
// What Chrome and Firefox say when a dynamic import's download fails.
const chrome = new TypeError(`Failed to fetch dynamically imported module: ${FILE}`)
const firefox = new TypeError(`error loading dynamically imported module: ${FILE}`)

describe('failedModuleUrl', () => {
  it("reads the file's address from Chrome's and Firefox's errors", () => {
    expect(failedModuleUrl(chrome, ORIGIN)).toBe(FILE)
    expect(failedModuleUrl(firefox, ORIGIN)).toBe(FILE)
  })

  it("gives nothing when the error doesn't name a file on this site", () => {
    expect(failedModuleUrl(new TypeError('Importing a module script failed.'), ORIGIN)).toBeNull() // Safari
    expect(failedModuleUrl(new TypeError('Failed to fetch dynamically imported module: https://elsewhere.test/x.js'), ORIGIN)).toBeNull()
    expect(failedModuleUrl(new TypeError('Failed to fetch dynamically imported module: not a url'), ORIGIN)).toBeNull()
    expect(failedModuleUrl(new TypeError('Failed to fetch dynamically imported module: javascript:alert(1)'), ORIGIN)).toBeNull()
    expect(failedModuleUrl(null, ORIGIN)).toBeNull()
  })
})

describe('retryImport', () => {
  it('uses the plain import while it works', async () => {
    const importer = vi.fn(() => Promise.resolve({ value: 1 }))
    const load = vi.fn()
    const code = retryImport(importer, load)
    expect(await code()).toEqual({ value: 1 })
    expect(await code()).toEqual({ value: 1 })
    expect(importer).toHaveBeenCalledTimes(2)
    expect(load).not.toHaveBeenCalled()
  })

  it('fetches the file under a fresh address on each try after a failure', async () => {
    vi.stubGlobal('location', { origin: ORIGIN })
    try {
      const importer = vi.fn(() => Promise.reject(chrome))
      const load = vi.fn((url: string) => (url.endsWith('retry=2') ? Promise.resolve({ value: 2 }) : Promise.reject(new TypeError('offline'))))
      const code = retryImport(importer, load)
      await expect(code()).rejects.toBe(chrome)
      await expect(code()).rejects.toThrow('offline')
      expect(await code()).toEqual({ value: 2 })
      expect(importer).toHaveBeenCalledTimes(1)
      expect(load.mock.calls.map((c) => c[0])).toEqual([`${FILE}?retry=1`, `${FILE}?retry=2`])
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("simply tries the plain import again when the error doesn't name the file", async () => {
    const safari = new TypeError('Importing a module script failed.')
    const importer = vi.fn().mockRejectedValueOnce(safari).mockResolvedValueOnce({ value: 3 })
    const load = vi.fn()
    const code = retryImport(importer, load)
    await expect(code()).rejects.toBe(safari)
    expect(await code()).toEqual({ value: 3 })
    expect(load).not.toHaveBeenCalled()
  })
})

describe('onDemand', () => {
  it('picks the part it was asked for, on the first try and on a fresh one', async () => {
    vi.stubGlobal('location', { origin: ORIGIN })
    try {
      const importer = vi.fn(() => Promise.reject(chrome))
      const load = vi.fn(() => Promise.resolve({ YouPage: 'the page' }))
      const page = onDemand(importer, (m: { YouPage: string }) => m.YouPage, load)
      await expect(page()).rejects.toBe(chrome)
      expect(await page()).toBe('the page')
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
