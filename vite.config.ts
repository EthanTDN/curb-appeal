/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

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

export default defineConfig({
  base: './',
  plugins: [react(), preloadBuildings()],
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
})
