/**
 * Registers the offline service worker. Some hosts refuse service workers, and in a sandboxed
 * frame even reading `navigator.serviceWorker` throws; the app works the same without one.
 * `prod` and `nav` are parameters so this can be tested.
 */
export function registerServiceWorker(prod: boolean = import.meta.env.PROD, nav: Navigator = navigator): void {
  if (!prod || !('serviceWorker' in nav)) return
  window.addEventListener('load', () => {
    try {
      nav.serviceWorker.register('./sw.js').catch(() => {})
    } catch {
      // Refused outright: nothing to do.
    }
  })
}
