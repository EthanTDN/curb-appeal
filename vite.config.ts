/// <reference types="vitest/config" />
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * The browser checks (`npm run e2e`) play a fixed list of made-up buildings, so they keep
 * passing whatever is in the real list. With FIXTURE_BUILDINGS set, the build ships
 * src/test/buildings.json in place of src/data/buildings.json. Never set it for a real deploy:
 * every building in that file is a sample.
 */
function fixtureBuildings(): Plugin {
  const fixture = resolve(process.cwd(), 'src/test/buildings.json')
  return {
    name: 'fixture-buildings',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!process.env.FIXTURE_BUILDINGS || !importer) return null
      if (!/[\\/]src[\\/]data[\\/]buildings\.ts$/.test(importer.split('?')[0]) || !source.startsWith('./buildings.json')) return null
      return fixture + source.slice('./buildings.json'.length) // keeps the "?url"
    },
    buildStart() {
      if (process.env.FIXTURE_BUILDINGS) console.log('\nFIXTURE_BUILDINGS is set: building with the made-up test buildings, not the real list.\n')
    },
  }
}

/**
 * The building list ships as its own hashed file (see src/data/buildings.ts). This adds a
 * preload link for it to index.html, so it downloads alongside the script instead of after
 * it, and so the service worker, which caches what index.html refers to, keeps it for offline.
 */
function preloadBuildings(): Plugin {
  return {
    name: 'preload-buildings',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const file = Object.keys(ctx.bundle ?? {}).find((name) => /(^|\/)buildings-[\w-]+\.json$/.test(name))
        if (!file) throw new Error('preload-buildings: buildings.json was not built as its own file')
        return [
          {
            tag: 'link',
            attrs: { rel: 'preload', as: 'fetch', type: 'application/json', href: `./${file}`, crossorigin: 'anonymous' },
            injectTo: 'head',
          },
        ]
      },
    },
  }
}

/**
 * Preloads the fonts the first screen draws with, so text appears in the right typeface
 * straight away instead of swapping in after the stylesheet has been read.
 */
const FIRST_SCREEN_FONTS = ['orelega-one-latin-400-normal', 'barlow-latin-400-normal', 'barlow-latin-600-normal', 'barlow-latin-700-normal']
function preloadFonts(): Plugin {
  return {
    name: 'preload-fonts',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const built = Object.keys(ctx.bundle ?? {})
        return FIRST_SCREEN_FONTS.map((font) => {
          const file = built.find((name) => name.includes(`/${font}-`) && name.endsWith('.woff2'))
          if (!file) throw new Error(`preload-fonts: ${font}.woff2 was not built`)
          return { tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `./${file}`, crossorigin: 'anonymous' }, injectTo: 'head' as const }
        })
      },
    },
  }
}

/**
 * Writes the list of built files into the service worker (public/sw.js), so it can cache
 * exactly this version for offline use and delete the files of older versions. It also makes
 * sw.js different on every deploy, which is how phones notice there is a new version.
 * Sign-in (Firebase) is only cached once a player uses it.
 */
function serviceWorkerFiles(): Plugin {
  let outDir = 'dist'
  let files: string[] = []
  return {
    name: 'service-worker-files',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    generateBundle(_options, bundle) {
      files = Object.keys(bundle).sort()
    },
    closeBundle() {
      const path = resolve(outDir, 'sw.js')
      const source = readFileSync(path, 'utf8')
      const lazy = files.filter((file) => /(^|\/)firebase-[\w-]+\.js$/.test(file))
      const filled = source
        .replace('/*__FILES__*/ []', JSON.stringify(files))
        .replace('/*__LAZY__*/ []', JSON.stringify(lazy))
      if (filled === source || !files.some((file) => file.endsWith('.js'))) throw new Error('service-worker-files: could not fill in sw.js')
      writeFileSync(path, filled)
    },
  }
}

/**
 * The title, description and picture that Discord, iMessage and others show when someone
 * posts the game's link. Those apps need full web addresses, so the address the game is
 * served from is a build setting (VITE_SITE_URL). The picture is public/og.png, drawn by
 * `npm run og`.
 */
const DEFAULT_SITE_URL = 'https://curb-appeal.buildsd.org'
const PREVIEW = {
  title: 'Curb Appeal',
  description: 'A dating-app parody where San Diego’s buildings have profiles. Swipe right to approve, left to deny, and collect your matches.',
  imageAlt: 'Curb Appeal: swipe right on San Diego’s buildings. Two building cards, one stamped Approved and one stamped Denied.',
}
function linkPreview(siteUrl: string): Plugin {
  const site = siteUrl.replace(/\/+$/, '')
  if (!/^https?:\/\/[^/]+/.test(site)) throw new Error(`link-preview: VITE_SITE_URL must be a full web address, got "${siteUrl}"`)
  const meta = (key: 'property' | 'name', name: string, content: string) => ({ tag: 'meta', attrs: { [key]: name, content }, injectTo: 'head' as const })
  return {
    name: 'link-preview',
    transformIndexHtml: () => [
      meta('property', 'og:type', 'website'),
      meta('property', 'og:site_name', PREVIEW.title),
      meta('property', 'og:title', PREVIEW.title),
      meta('property', 'og:description', PREVIEW.description),
      meta('property', 'og:url', `${site}/`),
      meta('property', 'og:image', `${site}/og.png`),
      meta('property', 'og:image:type', 'image/png'),
      meta('property', 'og:image:width', '1200'),
      meta('property', 'og:image:height', '630'),
      meta('property', 'og:image:alt', PREVIEW.imageAlt),
      meta('name', 'twitter:card', 'summary_large_image'),
    ],
  }
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    react(),
    fixtureBuildings(),
    preloadBuildings(),
    preloadFonts(),
    linkPreview(loadEnv(mode, process.cwd(), 'VITE_').VITE_SITE_URL || DEFAULT_SITE_URL),
    serviceWorkerFiles(),
  ],
  build: {
    // Small files are normally folded into the script. The building list must stay its own file
    // however short it is (the app fetches it, index.html preloads it, the service worker caches it).
    assetsInlineLimit: (file) => (/[\\/]buildings\.json$/.test(file) ? false : undefined),
  },
  // With `npm run api` running, `npm run dev` talks to the local API too.
  server: { proxy: { '/api': 'http://127.0.0.1:8788' } },
  // `vite preview` serves the built site alone, like a plain static host: no API behind it.
  preview: { proxy: {} },
  test: {
    // Unit tests only; the Playwright checks in e2e/ run with `npm run e2e`.
    include: ['src/**/*.test.{ts,tsx}', 'worker/**/*.test.ts'],
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
}))
