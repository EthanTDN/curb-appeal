// Curb Appeal service worker: makes the app load offline after the first visit.
// Pages: network first (so new versions show up), falling back to the cached copy.
// Everything else from this site: cache first (built files have content hashes in their names).
const CACHE = 'curb-appeal-v1'
const STATIC = ['manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png']
// Match on the address alone. Some hosts send "Vary: Origin"; the page's own requests carry an
// Origin header and the precache's don't, so without this a first visit's cache would never hit.
const MATCH = { ignoreVary: true }

// Finds the built files a page or stylesheet refers to.
function referencedUrls(text, base) {
  const found = new Set()
  for (const m of text.matchAll(/(?:src|href)="([^"]+)"|url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
    const ref = m[1] || m[2]
    if (!ref || ref.startsWith('data:') || ref.startsWith('#')) continue
    const url = new URL(ref, base)
    if (url.origin === self.location.origin) found.add(url.href)
  }
  return [...found]
}

async function precache() {
  const cache = await caches.open(CACHE)
  const shellUrl = new URL('./', self.registration.scope).href
  const shell = await fetch(shellUrl, { cache: 'reload' })
  if (!shell.ok) return
  const html = await shell.clone().text()
  await cache.put(shellUrl, shell)
  const urls = referencedUrls(html, shellUrl)
  for (const url of urls.filter((u) => u.endsWith('.css'))) {
    const res = await fetch(url)
    if (res.ok) urls.push(...referencedUrls(await res.clone().text(), url))
  }
  await cache.addAll([...new Set([...urls, ...STATIC.map((s) => new URL(s, shellUrl).href)])])
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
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
    const shellUrl = new URL('./', self.registration.scope).href
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put(shellUrl, res.clone()))
          return res
        })
        .catch(() => caches.match(shellUrl, MATCH)),
    )
    return
  }

  event.respondWith(
    caches.match(req, MATCH).then((hit) =>
      hit ||
      fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(req, copy))
        }
        return res
      }),
    ),
  )
})
