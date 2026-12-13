import { describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'
import { BackProvider, useBackCloses, useBackStack } from './BackContext'
import type { BackStack } from './backStack'

function fakeStack() {
  const open: (() => void)[] = []
  const stack: BackStack = {
    add(close) {
      open.push(close)
      return () => void open.splice(open.indexOf(close), 1)
    },
  }
  return { stack, open }
}

function Sheet({ onClose, open }: { onClose: () => void; open?: boolean }) {
  useBackCloses(useBackStack(), onClose, open)
  return null
}

describe('useBackCloses', () => {
  it('is on the stack while open, and off it once closed or gone', () => {
    const { stack, open } = fakeStack()
    const view = render(<BackProvider value={stack}><Sheet onClose={() => {}} open={false} /></BackProvider>)
    expect(open).toHaveLength(0)
    view.rerender(<BackProvider value={stack}><Sheet onClose={() => {}} open /></BackProvider>)
    expect(open).toHaveLength(1)
    view.rerender(<BackProvider value={stack}><Sheet onClose={() => {}} open={false} /></BackProvider>)
    expect(open).toHaveLength(0)
    view.rerender(<BackProvider value={stack}><Sheet onClose={() => {}} /></BackProvider>)
    expect(open).toHaveLength(1)
    view.unmount()
    expect(open).toHaveLength(0)
  })

  it('calls the close it was last given, without registering again', () => {
    const { stack, open } = fakeStack()
    const add = vi.spyOn(stack, 'add')
    const first = vi.fn()
    const second = vi.fn()
    const view = render(<BackProvider value={stack}><Sheet onClose={first} /></BackProvider>)
    view.rerender(<BackProvider value={stack}><Sheet onClose={second} /></BackProvider>)
    open[0]()
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
    expect(add).toHaveBeenCalledTimes(1)
  })

  it('does nothing where the app was given no Back handling', () => {
    expect(() => render(<Sheet onClose={() => {}} />)).not.toThrow()
  })
})
