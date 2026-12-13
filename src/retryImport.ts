// Fetching the game's on-demand code again after a failed download.
//
// Some browsers remember a module that failed to download, and from then on fail every import of
// that address without asking the network again (the HTML standard allows it). In those
// browsers a plain second try can never work, however good the connection has become. So a
// second try imports the same file under a fresh address (the same path with ?retry=1, then
// ?retry=2): the browser treats it as a new module and fetches it. The file's own imports
// carry no query, so the parts it shares with the rest of the game stay the same modules.

/** Imports a module by address. Injected in tests. */
export type ImportUrl = (url: string) => Promise<unknown>

const importUrl: ImportUrl = (url) => import(/* @vite-ignore */ url)

/**
 * Wraps a dynamic import so each try after a failure fetches the file under a fresh address.
 * Where the browser's error doesn't name the file (Safari's doesn't), it simply tries again.
 */
export function retryImport<M>(importer: () => Promise<M>, load: ImportUrl = importUrl): () => Promise<M> {
  let failed: string | null = null
  let tries = 0
  return () => {
    if (failed === null) {
      return importer().catch((error: unknown) => {
        failed = failedModuleUrl(error)
        throw error
      })
    }
    tries += 1
    const url = new URL(failed)
    url.searchParams.set('retry', String(tries))
    return load(url.href) as Promise<M>
  }
}

/** Code fetched on demand, then one part of it picked out: a page's component, say. */
export function onDemand<M, T>(importer: () => Promise<M>, pick: (module: M) => T, load?: ImportUrl): () => Promise<T> {
  const code = retryImport(importer, load)
  return () => code().then(pick)
}

/**
 * The address in a browser's "failed to fetch dynamically imported module" error, if it names
 * one on this site. Anything else (no address, another site, not http) gives null.
 */
export function failedModuleUrl(error: unknown, origin = globalThis.location?.origin): string | null {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  const named = /dynamically imported module:?\s+(\S+)/i.exec(message)?.[1]
  if (!named || !origin) return null
  try {
    const url = new URL(named)
    return url.origin === origin && (url.protocol === 'http:' || url.protocol === 'https:') ? url.href : null
  } catch {
    return null
  }
}
