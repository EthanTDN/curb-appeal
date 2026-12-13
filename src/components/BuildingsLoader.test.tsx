import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import { buildingsUrl, loadBuildings } from '../data/buildings'
import indexHtml from '../../index.html?raw'
import { BuildingsLoader } from './BuildingsLoader'

const buildings = raw as Building[]
const names = (list: Building[]) => <ul>{list.map((b) => <li key={b.id}>{b.name}</li>)}</ul>

describe('BuildingsLoader', () => {
  it('says it is loading, then renders the app with the buildings', async () => {
    let finish!: (list: Building[]) => void
    const load = () => new Promise<Building[]>((resolve) => (finish = resolve))
    render(<BuildingsLoader load={load}>{names}</BuildingsLoader>)
    expect(screen.getByRole('status')).toHaveTextContent('Loading buildings')
    finish(buildings)
    expect(await screen.findByText(buildings[0].name)).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('fades the loading line in, unless the first screen was already showing it', () => {
    const never = () => new Promise<Building[]>(() => {})
    const fresh = render(<BuildingsLoader load={never}>{names}</BuildingsLoader>)
    expect(screen.getByRole('status').closest('section')).not.toHaveClass('is-shown')
    fresh.unmount()
    render(<BuildingsLoader load={never} waited>{names}</BuildingsLoader>)
    expect(screen.getByRole('status').closest('section')).toHaveClass('loading', 'is-shown')
  })

  it("is the same screen as the one index.html draws before the game's code arrives", () => {
    const page = new DOMParser().parseFromString(indexHtml, 'text/html')
    const first = page.querySelector('#root > .app')!
    const { container } = render(<BuildingsLoader load={() => new Promise<Building[]>(() => {})}>{names}</BuildingsLoader>)
    // Tag, classes and text of everything on screen. The note for browsers without scripts and
    // the class that hides the loading line there are index.html's own.
    const shape = (root: Element) => {
      const copy = root.cloneNode(true) as Element
      copy.querySelectorAll('noscript').forEach((n) => n.remove())
      return [copy, ...copy.querySelectorAll('*')].map((el) => {
        const classes = [...el.classList].filter((c) => c !== 'boot').sort().join('.')
        const own = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent!.trim()).join('')
        return `${el.tagName.toLowerCase()}.${classes} "${own}"`
      })
    }
    expect(shape(first)).toEqual(shape(container.querySelector('.app')!))
    expect(first.querySelector('.boot [role="status"]')!.textContent).toBe('Loading buildings…')
    expect(page.querySelector('noscript')!.textContent).toContain('#root .boot { display: none; }')
  })

  it('offers a retry when the list cannot be loaded, and recovers', async () => {
    const load = vi.fn<() => Promise<Building[]>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(buildings)
    const user = userEvent.setup()
    render(<BuildingsLoader load={load}>{names}</BuildingsLoader>)
    expect(await screen.findByRole('heading', { name: "Couldn't load the buildings" })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText(buildings[0].name)).toBeInTheDocument()
    expect(load).toHaveBeenCalledTimes(2)
  })
})

describe('loadBuildings', () => {
  const respond = (body: unknown, status = 200) =>
    vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch

  it('fetches the list from its own file', async () => {
    const fetcher = respond(buildings)
    await expect(loadBuildings(fetcher)).resolves.toHaveLength(buildings.length)
    expect(fetcher).toHaveBeenCalledWith(buildingsUrl)
    expect(buildingsUrl).toMatch(/buildings.*\.json/)
  })

  it('fails on an error response or on anything that is not a list', async () => {
    await expect(loadBuildings(respond({}, 404))).rejects.toThrow('HTTP 404')
    await expect(loadBuildings(respond({ not: 'a list' }))).rejects.toThrow('not a list')
  })
})
