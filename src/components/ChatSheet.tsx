import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Building } from '../data/schema'
import { answerChat, chatMessages, chatReplies } from '../game/chat'
import { useSound } from '../sound/SoundContext'
import { BuildingArt } from './BuildingArt'
import { Dialog } from './Dialog'

/** How long the building "types" before each of its messages, in milliseconds. */
export const TYPING_MS = 900

const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * The chat with a matched building. The player taps one of three replies; the building types for
 * a moment and answers, then asks the next thing. What was said before shows at once.
 */
export function ChatSheet({ building, picks, when = null, onPick, onClose, pace }: {
  building: Building
  /** The reply picked in each round so far (src/game/chat.ts). */
  picks: number[]
  /** When they matched, in words ("today", "Dec 3"), if that is known. */
  when?: string | null
  /** The picks with the new reply added, to be kept. */
  onPick: (picks: number[]) => void
  onClose: () => void
  /** Typing time per message; 0 shows each at once. Defaults to TYPING_MS, or 0 with reduced motion. */
  pace?: number
}) {
  const messages = chatMessages(building, picks)
  const replies = chatReplies(building, picks)
  const sound = useSound()
  const [typing] = useState(() => pace ?? (reducedMotion() ? 0 : TYPING_MS))
  // How many messages are on screen. What was said before opening shows at once; what comes after
  // a reply appears one message at a time.
  const [shown, setShown] = useState(messages.length)
  const total = messages.length
  const waiting = shown < total
  const nextFrom = messages[shown]?.from
  const player = useRef(sound)
  player.current = sound

  useEffect(() => {
    if (!nextFrom) return
    // The player's own reply shows at once; the building's comes after a moment of typing.
    if (nextFrom === 'you') {
      setShown((n) => n + 1)
      return
    }
    // Without typing time (reduced motion) the answer and the next question come together, with one sound.
    if (typing === 0) {
      setShown((n) => n + 1)
      if (shown + 1 === total) player.current.play('message')
      return
    }
    const timer = window.setTimeout(() => {
      setShown((n) => n + 1)
      player.current.play('message')
    }, typing)
    return () => window.clearTimeout(timer)
  }, [shown, nextFrom, typing, total])

  // Keep the newest message in view.
  const log = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = log.current
    if (el) el.scrollTop = el.scrollHeight
  }, [shown, waiting])

  // After a reply the buttons go away until the building has answered. Focus waits on the reply
  // area, so the keyboard and screen readers aren't sent back to the top of the sheet.
  const replyArea = useRef<HTMLDivElement>(null)
  const pick = (choice: number) => {
    const next = answerChat({ [building.id]: picks }, building, choice)
    if (!next) return
    replyArea.current?.focus()
    onPick(next[building.id])
  }

  return (
    <Dialog label={`Chat with ${building.name}`} onClose={onClose} className="sheet chat">
      <div className="chat-head">
        <span className="chat-face" data-land-use={building.landUse} aria-hidden="true">
          <BuildingArt building={building} />
        </span>
        <div className="chat-who">
          <h2 className="chat-name">{building.name}</h2>
          <p className="chat-meta">{when ? `Matched ${when}` : building.neighborhood}</p>
        </div>
        <button type="button" className="close close-inline" onClick={onClose} aria-label="Close chat">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>

      <div className="chat-log" ref={log} role="log" aria-label={`Messages with ${building.name}`} tabIndex={0}>
        <ol>
        {messages.slice(0, shown).map((m, i) => (
          <li key={i} className={`bubble from-${m.from}`}>
            <span className="visually-hidden">{m.from === 'you' ? 'You: ' : `${building.name}: `}</span>
            {m.text}
          </li>
        ))}
        {waiting && nextFrom === 'them' && (
          <li className="bubble from-them is-typing" aria-hidden="true">
            <i /><i /><i />
          </li>
        )}
        </ol>
      </div>

      <div className={`chat-replies${!waiting && !replies ? ' is-over' : ''}`} ref={replyArea} tabIndex={-1} role="group" aria-label="Your replies">
        {waiting ? null : replies ? (
          replies.map((text, i) => (
            <button key={text} type="button" className="reply" data-sound="send" onClick={() => pick(i)}>
              {text}
            </button>
          ))
        ) : (
          <p className="chat-end">That’s all {building.name} has to say for now.</p>
        )}
      </div>
    </Dialog>
  )
}
