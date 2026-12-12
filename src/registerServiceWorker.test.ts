import { afterEach, describe, expect, it, vi } from 'vitest'
import { registerServiceWorker } from './registerServiceWorker'

/** Runs what registerServiceWorker() left waiting for the page to finish loading. */
function load() {
  window.dispatchEvent(new Event('load'))
}

describe('registerServiceWorker', () => {
  const added: EventListener[] = []
  const add = window.addEventListener.bind(window)
  vi.spyOn(window, 'addEventListener').mockImplementation((type: string, fn: unknown, opts?: unknown) => {
    if (type === 'load') added.push(fn as EventListener)
    add(type, fn as EventListener, opts as AddEventListenerOptions)
  })
  afterEach(() => {
    for (const fn of added.splice(0)) window.removeEventListener('load', fn)
  })

  it('registers the worker once the page has loaded, in a production build', () => {
    const register = vi.fn(async () => ({}))
    registerServiceWorker(true, { serviceWorker: { register } } as unknown as Navigator)
    expect(register).not.toHaveBeenCalled()
    load()
    expect(register).toHaveBeenCalledWith('./sw.js')
  })

  it('does nothing in development, or in a browser without service workers', () => {
    const register = vi.fn(async () => ({}))
    registerServiceWorker(false, { serviceWorker: { register } } as unknown as Navigator)
    registerServiceWorker(true, {} as Navigator)
    load()
    expect(register).not.toHaveBeenCalled()
  })

  it('shrugs off a host that refuses the worker', async () => {
    const register = vi.fn(async () => {
      throw new Error('refused')
    })
    registerServiceWorker(true, { serviceWorker: { register } } as unknown as Navigator)
    expect(load).not.toThrow()
    await Promise.resolve()
  })

  it('shrugs off a sandboxed frame, where even asking for service workers throws', () => {
    const sandboxed = {}
    Object.defineProperty(sandboxed, 'serviceWorker', {
      get() {
        throw new DOMException('Service worker is disabled because the context is sandboxed', 'SecurityError')
      },
    })
    registerServiceWorker(true, sandboxed as Navigator)
    // An error thrown inside an event listener is reported to the window, not to the caller.
    const errors: unknown[] = []
    const onError = (e: ErrorEvent) => {
      errors.push(e.error)
      e.preventDefault()
    }
    window.addEventListener('error', onError)
    load()
    window.removeEventListener('error', onError)
    expect(errors).toEqual([])
  })
})
