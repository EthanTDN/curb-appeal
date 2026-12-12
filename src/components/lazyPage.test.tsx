import { Suspense } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { lazyPage } from './lazyPage'

const Hello = ({ name }: { name: string }) => <p>Hello, {name}</p>
const show = (Page: ReturnType<typeof lazyPage<{ name: string }>>) =>
  render(
    <Suspense fallback={<p>Loading…</p>}>
      <Page name="Sam" />
    </Suspense>,
  )

/** A loader the test settles by hand. */
function manual() {
  let ok!: () => void
  let fail!: () => void
  const load = vi.fn(
    () =>
      new Promise<typeof Hello>((resolve, reject) => {
        ok = () => resolve(Hello)
        fail = () => reject(new Error('offline'))
      }),
  )
  return { load, ok: () => ok(), fail: () => fail() }
}

describe('lazyPage', () => {
  it('fetches nothing until the page is shown or preloaded', () => {
    const { load } = manual()
    lazyPage(load)
    expect(load).not.toHaveBeenCalled()
  })

  it('shows the fallback while the code is on its way, then the page', async () => {
    const m = manual()
    show(lazyPage(m.load))
    expect(screen.getByText('Loading…')).toBeInTheDocument()
    m.ok()
    expect(await screen.findByText('Hello, Sam')).toBeInTheDocument()
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument()
  })

  it('renders at once, with no fallback, once it has been preloaded', async () => {
    const m = manual()
    const Page = lazyPage(m.load)
    const ready = Page.preload()
    m.ok()
    await ready
    show(Page)
    expect(screen.getByText('Hello, Sam')).toBeInTheDocument()
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument()
  })

  it('fetches the code once, however often it is preloaded or shown', async () => {
    const m = manual()
    const Page = lazyPage(m.load)
    void Page.preload()
    const again = Page.preload()
    show(Page)
    m.ok()
    await again
    expect(await screen.findByText('Hello, Sam')).toBeInTheDocument()
    expect(m.load).toHaveBeenCalledTimes(1)
  })

  it('says so when the code cannot be fetched, and fetches it again on "Try again"', async () => {
    const user = userEvent.setup()
    const m = manual()
    show(lazyPage(m.load))
    m.fail()
    expect(await screen.findByRole('heading', { name: "Couldn't load this page" })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(m.load).toHaveBeenCalledTimes(2)
    m.ok()
    expect(await screen.findByText('Hello, Sam')).toBeInTheDocument()
  })

  it('offers to reload the game when trying again fails too', async () => {
    const user = userEvent.setup()
    const reload = vi.fn()
    const m = manual()
    render(
      <Suspense fallback={<p>Loading…</p>}>
        {(() => {
          const Page = lazyPage(m.load, reload)
          return <Page name="Sam" />
        })()}
      </Suspense>,
    )
    m.fail()
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    m.fail()
    await user.click(await screen.findByRole('button', { name: 'Reload the game' }))
    expect(reload).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })

  it('a preload that fails does not take anything down: the page offers to try again when opened', async () => {
    const m = manual()
    const Page = lazyPage(m.load)
    const ready = Page.preload()
    m.fail()
    await expect(ready).resolves.toBeUndefined()
    // Preloading again is not a second attempt: only the player's "Try again" is.
    await Page.preload()
    expect(m.load).toHaveBeenCalledTimes(1)
    show(Page)
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})
