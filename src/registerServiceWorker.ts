/** Registers the offline service worker in production builds. Some hosts (or sandboxed
 * previews) refuse service workers; the app works the same without one. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}
