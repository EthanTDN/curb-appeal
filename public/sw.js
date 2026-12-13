// Curb Appeal service worker: makes the app load offline after the first visit.
// Pages: network first (so new versions show up), falling back to the cached copy.
// Everything else from this site: cache first (built files have content hashes in their names).
//
// The build fills in the two lists below (vite.config.ts), so this file changes with every
// deploy. That is what makes phones pick up a new version: the browser sees a new sw.js,
// installs it (caching the new files) and activates it (deleting the old ones).
const FILES = /*__FILES__*/ [] // every file the build produced, relative to the site root
const LAZY = /*__LAZY__*/ [] // of those, the ones cached only once they are first used
const CACHE = 'curb-appeal-v1'
const STATIC = ['manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png']
// Match on the address alone. Some hosts send "Vary: Origin"; the page's own requests carry an
// Origin header and the precache's don't, so without this a first visit's cache would never hit.
const MATCH = { ignoreVary: true }

const shellUrl = () => new URL('./', self.registration.scope).href
const siteUrl = (file) => new URL(file, shellUrl()).href

async function precache() {
  const cache = await caches.open(CACHE)
  const shell = await fetch(shellUrl(), { cache: 'reload' })
  if (!shell.ok) return
  await cache.put(shellUrl(), shell)
  const wanted = [...FILES.filter((file) => !LAZY.includes(file) && file !== 'index.html' && file !== 'sw.js'), ...STATIC]
  await cache.addAll([...new Set(wanted.map(siteUrl))])
}

// Built files from older versions: under assets/ and not part of this build.
async function deleteOldFiles() {
  const cache = await caches.open(CACHE)
  const current = new Set(FILES.map(siteUrl))
  const assets = siteUrl('assets/')
  const stale = (await cache.keys()).filter((req) => req.url.startsWith(assets) && !current.has(req.url))
  await Promise.all(stale.map((req) => cache.delete(req)))
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(deleteOldFiles)
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin) return
  // The API is live data: never answer it from this cache, and never store it here.
  if (url.pathname.startsWith('/api/')) return

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put(shellUrl(), res.clone()))
          return res
        })
        .catch(() => caches.match(shellUrl(), MATCH)),
    )
    return
  }

  // A second try at a file that failed to download asks for it under a fresh address (?retry=n,
  // src/retryImport.ts). It is the same file, so it is looked up and kept under its plain address.
  const plain = new URL(url)
  plain.searchParams.delete('retry')
  const key = url.searchParams.has('retry') ? plain.href : req
  event.respondWith(
    caches.match(key, MATCH).then((hit) =>
      hit ||
      fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(key, copy))
        }
        return res
      }),
    ),
  )
})
