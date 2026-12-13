import { useState, type ReactNode } from 'react'
import type { AvatarId } from '../data/avatars'
import { Avatar } from './Avatar'

export type Tab = 'swipe' | 'portfolio' | 'leaderboards' | 'you'

const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const ICON: Record<Tab, ReactNode> = {
  // Two cards, the front one with a heart.
  swipe: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="9" y="2.5" width="11.5" height="15.5" rx="2" {...line} />
      <rect x="3.5" y="6" width="11.5" height="15.5" rx="2" {...line} fill="var(--tab-bg)" />
      <path d="M9.25 16.6 6.9 14.3a1.5 1.5 0 1 1 2.35-1.8 1.5 1.5 0 1 1 2.35 1.8Z" fill="currentColor" />
    </svg>
  ),
  // A wall of collected buildings.
  portfolio: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" {...line} />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" {...line} />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" {...line} />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" {...line} />
    </svg>
  ),
  // A winners' podium.
  leaderboards: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3.5 20.5v-8h5.5v8M9 20.5v-16h6v16M15 20.5v-11h5.5v11M2 20.5h20" {...line} />
    </svg>
  ),
  you: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8" r="4" {...line} />
      <path d="M4 20.5c1.3-4.2 4.3-6.5 8-6.5s6.7 2.3 8 6.5" {...line} />
    </svg>
  ),
}

const LABEL: Record<Tab, string> = { swipe: 'Swipe', portfolio: 'Portfolio', leaderboards: 'Leaderboards', you: 'You' }

/** The game's four pages, always one tap away at the bottom of the screen. */
export function TabBar({ current, onGo, matchCount, news = false, leaderboards, avatar }: {
  /** The page being shown, or null for a page that isn't one of the tabs. */
  current: Tab | null
  onGo: (tab: Tab) => void
  /** Buildings in the portfolio, shown as a badge once there is one. */
  matchCount: number
  /** A match has written: a dot on the Portfolio tab. The tile in the portfolio says which one. */
  news?: boolean
  /** False where this build has no API, so there are no leaderboards to show. */
  leaderboards: boolean
  /** The player's avatar once they have a profile. */
  avatar?: AvatarId
}) {
  // The badge pops when the count changes, not when the page loads.
  const [startCount] = useState(matchCount)
  const tabs: Tab[] = leaderboards ? ['swipe', 'portfolio', 'leaderboards', 'you'] : ['swipe', 'portfolio', 'you']
  return (
    <nav className="tabbar" aria-label="Main">
      {tabs.map((tab) => (
        <button
          key={tab}
          type="button"
          className="tab"
          aria-current={current === tab ? 'page' : undefined}
          aria-describedby={tab === 'portfolio' && news ? 'tab-news-note' : undefined}
          onClick={() => onGo(tab)}
        >
          <span className="tab-icon">
            {tab === 'you' && avatar ? <Avatar id={avatar} size={26} /> : ICON[tab]}
            {tab === 'portfolio' && news && <span className="tab-news" aria-hidden="true" />}
          </span>
          <span className="tab-label">{LABEL[tab]}</span>
          {tab === 'portfolio' && matchCount > 0 && (
            <>
              {' '}
              <span className={`tab-count${matchCount !== startCount ? ' pop' : ''}`} key={matchCount}>{matchCount}</span>
            </>
          )}
        </button>
      ))}
      {news && <span id="tab-news-note" hidden>A match sent you a message</span>}
    </nav>
  )
}
