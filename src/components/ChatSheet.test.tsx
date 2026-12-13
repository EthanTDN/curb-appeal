import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import raw from '../test/buildings.json'
import type { Building } from '../data/schema'
import { chatMessages, chatReplies } from '../game/chat'
import { CHAT_DAYS, ROUNDS_PER_DAY, withPick, type ChatEntry } from '../game/chatLog'
import { SoundProvider } from '../sound/SoundContext'
import { SILENT, type SoundPlayer } from '../sound/player'
import { axeProblems } from '../test/axe'
import { ChatSheet, TYPING_MS } from './ChatSheet'

const building = (raw as Building[])[0]

/** The local date `n` days after Monday, Dec 7, 2026. */
const dayAfter = (n: number) => new Date(Date.UTC(2026, 11, 7 + n)).toISOString().slice(0, 10)
const TODAY = dayAfter(0)

/** A chat with `days` whole days answered, each on its own date. */
const daysIn = (days: number, choice = 2): ChatEntry => ({
  picks: Array(days * ROUNDS_PER_DAY).fill(choice),
  finished: Array.from({ length: days }, (_, d) => dayAfter(d)),
  read: days,
})

function show(entry: ChatEntry | undefined, opts: { today?: string; pace?: number; onPick?: (entry: ChatEntry) => void; onClose?: () => void; sound?: SoundPlayer } = {}) {
  const today = opts.today ?? TODAY
  const props = { building, today, when: 'today', onPick: opts.onPick ?? (() => {}), onClose: opts.onClose ?? (() => {}), pace: opts.pace ?? 0 }
  const wrap = (e: ChatEntry | undefined) => (
    <SoundProvider value={opts.sound ?? SILENT}>
      <ChatSheet {...props} entry={e} />
    </SoundProvider>
  )
  const utils = render(wrap(entry))
  return { ...utils, again: (e: ChatEntry) => utils.rerender(wrap(e)), dialog: screen.getByRole('dialog', { name: `Chat with ${building.name}` }) }
}

const items = () => within(screen.getByRole('log')).queryAllByRole('listitem').map((li) => li.textContent)
const bubbles = () => [...screen.getByRole('log').querySelectorAll('.bubble:not(.is-typing)')].map((li) => li.textContent)
const replyButtons = () => within(screen.getByRole('group', { name: 'Your replies' })).queryAllByRole('button')
const asShown = (e: ChatEntry | undefined, today = TODAY) =>
  chatMessages(building, e, today).map((m) => (m.from === 'day' ? m.text : `${m.from === 'you' ? 'You' : building.name}: ${m.text}`))

afterEach(() => vi.useRealTimers())

describe('the chat with a match', () => {
  it('opens on day 1 with the building’s first message, and three replies to pick from', () => {
    const { dialog } = show(undefined)
    expect(within(dialog).getByRole('heading', { name: building.name })).toBeInTheDocument()
    expect(within(dialog).getByText('Matched today')).toBeInTheDocument()
    expect(items()).toEqual(['Day 1', `${building.name}: ${chatMessages(building, undefined, TODAY)[1].text}`])
    expect(replyButtons().map((b) => b.textContent)).toEqual(chatReplies(building, undefined, TODAY))
  })

  it('passes the chat with the picked reply on, and shows the answer and the next question', async () => {
    const onPick = vi.fn()
    const { again } = show(undefined, { onPick })
    await userEvent.setup().click(replyButtons()[1])
    const next = withPick(undefined, 1, TODAY)
    expect(onPick).toHaveBeenCalledWith(next)
    again(next)
    expect(items()).toEqual(asShown(next))
    expect(replyButtons().map((b) => b.textContent)).toEqual(chatReplies(building, next, TODAY))
  })

  it('shows the player’s reply at once, and the building’s answer after a moment of typing', () => {
    vi.useFakeTimers()
    const played: string[] = []
    const sound: SoundPlayer = { ...SILENT, play: (n) => void played.push(n) }
    const { again } = show(undefined, { pace: TYPING_MS, sound })
    again(withPick(undefined, 0, TODAY))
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

  it('after the day’s three rounds, says the building will write again tomorrow', () => {
    show(daysIn(1), { today: dayAfter(0) })
    expect(items()).toEqual(asShown(daysIn(1), dayAfter(0)))
    expect(replyButtons()).toHaveLength(0)
    expect(screen.getByText(`${building.name} will write again tomorrow.`)).toBeInTheDocument()
  })

  it('opens the next day the day after, under its own heading', () => {
    show(daysIn(3), { today: dayAfter(3) })
    expect(within(screen.getByRole('log')).getAllByText(/^Day \d$/).map((li) => li.textContent)).toEqual(['Day 1', 'Day 2', 'Day 3', 'Day 4'])
    expect(replyButtons()).toHaveLength(3)
  })

  it('shows a finished week whole, with a goodbye note in place of the replies', () => {
    const week = daysIn(CHAT_DAYS)
    show(week, { today: dayAfter(CHAT_DAYS) })
    expect(items()).toEqual(asShown(week, dayAfter(CHAT_DAYS)))
    expect(replyButtons()).toHaveLength(0)
    expect(screen.getByText(`That’s the end of your week with ${building.name}.`)).toBeInTheDocument()
  })

  it('closes from its close button', async () => {
    const onClose = vi.fn()
    show(undefined, { onClose })
    await userEvent.setup().click(screen.getByRole('button', { name: 'Close chat' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('has no accessibility problems, under way, waiting or finished', async () => {
    const { unmount } = show(withPick(undefined, 0, TODAY))
    expect(await axeProblems()).toEqual([])
    unmount()
    const waiting = show(daysIn(2), { today: dayAfter(1) })
    expect(await axeProblems()).toEqual([])
    waiting.unmount()
    show(daysIn(CHAT_DAYS, 0), { today: dayAfter(CHAT_DAYS) })
    expect(await axeProblems()).toEqual([])
  })
})
