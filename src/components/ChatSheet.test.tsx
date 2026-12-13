import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import { chatMessages, chatReplies, chatScript } from '../game/chat'
import { SoundProvider } from '../sound/SoundContext'
import { SILENT, type SoundPlayer } from '../sound/player'
import { axeProblems } from '../test/axe'
import { ChatSheet, TYPING_MS } from './ChatSheet'

const building = (raw as Building[])[0]
const rounds = chatScript(building).rounds.length

function show(picks: number[], opts: { pace?: number; onPick?: (picks: number[]) => void; onClose?: () => void; sound?: SoundPlayer } = {}) {
  const props = { building, when: 'today', onPick: opts.onPick ?? (() => {}), onClose: opts.onClose ?? (() => {}), pace: opts.pace ?? 0 }
  const wrap = (p: number[]) => (
    <SoundProvider value={opts.sound ?? SILENT}>
      <ChatSheet {...props} picks={p} />
    </SoundProvider>
  )
  const utils = render(wrap(picks))
  return { ...utils, again: (p: number[]) => utils.rerender(wrap(p)), dialog: screen.getByRole('dialog', { name: `Chat with ${building.name}` }) }
}

const bubbles = () => within(screen.getByRole('log')).queryAllByRole('listitem').map((li) => li.textContent)
const replyButtons = () => within(screen.getByRole('group', { name: 'Your replies' })).queryAllByRole('button')

afterEach(() => vi.useRealTimers())

describe('the chat with a match', () => {
  it('opens on the building’s first message, with three replies to pick from', () => {
    const { dialog } = show([])
    expect(within(dialog).getByRole('heading', { name: building.name })).toBeInTheDocument()
    expect(within(dialog).getByText('Matched today')).toBeInTheDocument()
    expect(bubbles()).toEqual([`${building.name}: ${chatMessages(building)[0].text}`])
    expect(replyButtons().map((b) => b.textContent)).toEqual(chatReplies(building))
  })

  it('passes the picked reply on, and shows the answer and the next question', async () => {
    const onPick = vi.fn()
    const { again } = show([], { onPick })
    await userEvent.setup().click(replyButtons()[1])
    expect(onPick).toHaveBeenCalledWith([1])
    again([1])
    const said = chatMessages(building, [1])
    expect(bubbles()).toEqual(said.map((m) => `${m.from === 'you' ? 'You' : building.name}: ${m.text}`))
    expect(replyButtons().map((b) => b.textContent)).toEqual(chatReplies(building, [1]))
  })

  it('shows the player’s reply at once, and the building’s answer after a moment of typing', () => {
    vi.useFakeTimers()
    const played: string[] = []
    const sound: SoundPlayer = { ...SILENT, play: (n) => void played.push(n) }
    const { again } = show([], { pace: TYPING_MS, sound })
    again([0])
    // Their reply is in, the building is typing, and there's nothing to tap until it answers.
    expect(bubbles()).toHaveLength(2)
    expect(document.querySelector('.is-typing')).toBeInTheDocument()
    expect(replyButtons()).toHaveLength(0)
    act(() => void vi.advanceTimersByTime(TYPING_MS))
    expect(bubbles()).toHaveLength(3)
    expect(played).toEqual(['message'])
    act(() => void vi.advanceTimersByTime(TYPING_MS))
    expect(bubbles()).toHaveLength(4)
    expect(document.querySelector('.is-typing')).not.toBeInTheDocument()
    expect(replyButtons()).toHaveLength(3)
  })

  it('shows a finished chat whole, with a note in place of the replies', () => {
    show(Array.from({ length: rounds }, () => 2))
    expect(bubbles()).toHaveLength(chatMessages(building, Array.from({ length: rounds }, () => 2)).length)
    expect(replyButtons()).toHaveLength(0)
    expect(screen.getByText(`That’s all ${building.name} has to say for now.`)).toBeInTheDocument()
  })

  it('closes from its close button', async () => {
    const onClose = vi.fn()
    show([], { onClose })
    await userEvent.setup().click(screen.getByRole('button', { name: 'Close chat' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('has no accessibility problems, under way or finished', async () => {
    const { unmount } = show([0])
    expect(await axeProblems()).toEqual([])
    unmount()
    show(Array.from({ length: rounds }, () => 0))
    expect(await axeProblems()).toEqual([])
  })
})
