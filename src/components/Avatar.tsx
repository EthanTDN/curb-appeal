import type { ReactNode } from 'react'
import type { AvatarId } from '../data/avatars'
import { COLOR, LAND_USE_COLOR } from '../theme'

const INK = COLOR.ink
const WALL = COLOR.card
const YELLOW = LAND_USE_COLOR.residential
const ORANGE = LAND_USE_COLOR['mixed-use']
const RED = LAND_USE_COLOR.commercial
const BLUE = LAND_USE_COLOR.civic
const GREEN = LAND_USE_COLOR.park

const line = { stroke: INK, strokeWidth: 3, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }

const DRAWINGS: Record<AvatarId, { bg: string; art: ReactNode }> = {
  'hard-hat': {
    bg: BLUE,
    art: (
      <>
        <path d="M15 41a17 17 0 0 1 34 0Z" fill={YELLOW} {...line} />
        <rect x="10" y="40" width="44" height="7" rx="3.5" fill={YELLOW} {...line} />
        <path d="M32 24v16M24 28l2 12M40 28l-2 12" {...line} fill="none" />
      </>
    ),
  },
  palm: {
    bg: ORANGE,
    art: (
      <>
        <path d="M34 56c1-11 0-20-3-30" fill="none" {...line} strokeWidth={4} />
        <path d="M31 25C25 12 12 12 7 23c9-1 16 0 24 2Z" fill={GREEN} {...line} strokeWidth={2} />
        <path d="M31 25c5-12 18-13 25-5-9 0-17 2-25 5Z" fill={GREEN} {...line} strokeWidth={2} />
        <path d="M31 25c-3-9-1-15 6-18 0 7-2 12-6 18Z" fill={GREEN} {...line} strokeWidth={2} />
        <path d="M31 25c-9 0-15 6-16 14 6-5 11-9 16-14Z" fill={GREEN} {...line} strokeWidth={2} />
        <path d="M31 25c8 1 13 7 13 15-5-6-9-10-13-15Z" fill={GREEN} {...line} strokeWidth={2} />
      </>
    ),
  },
  trolley: {
    bg: YELLOW,
    art: (
      <>
        <path d="M26 19l6-8 6 8" fill="none" {...line} />
        <rect x="13" y="19" width="38" height="28" rx="6" fill={RED} {...line} />
        <rect x="18" y="24" width="12" height="9" rx="2" fill={WALL} {...line} strokeWidth={2.5} />
        <rect x="34" y="24" width="12" height="9" rx="2" fill={WALL} {...line} strokeWidth={2.5} />
        <path d="M13 39h38" {...line} />
        <circle cx="22" cy="50" r="4" fill={INK} />
        <circle cx="42" cy="50" r="4" fill={INK} />
      </>
    ),
  },
  taco: {
    bg: GREEN,
    art: (
      <>
        <path d="M9 46a23 23 0 0 1 46 0" fill="none" stroke="#9BD06F" strokeWidth={7} strokeLinecap="round" />
        <circle cx="20" cy="27" r="4" fill={RED} {...line} strokeWidth={2} />
        <circle cx="32" cy="23" r="4" fill={RED} {...line} strokeWidth={2} />
        <circle cx="44" cy="27" r="4" fill={RED} {...line} strokeWidth={2} />
        <path d="M12 47a20 20 0 0 1 40 0Z" fill={YELLOW} {...line} />
        <path d="M20 42c3-3 6-3 9 0M35 42c3-3 6-3 9 0" fill="none" {...line} strokeWidth={2} />
      </>
    ),
  },
  crane: {
    bg: BLUE,
    art: (
      <>
        <path d="M10 17h46" {...line} strokeWidth={4} />
        <rect x="11" y="17" width="8" height="7" fill={INK} />
        <rect x="27" y="17" width="7" height="38" fill={YELLOW} {...line} />
        <path d="M27 26l7 8M34 26l-7 8M27 38l7 8M34 38l-7 8" {...line} strokeWidth={2} fill="none" />
        <path d="M30.5 17l0-7" {...line} />
        <path d="M48 17v16" {...line} strokeWidth={2} />
        <path d="M45 33h6l-1 5h-4Z" fill={WALL} {...line} strokeWidth={2} />
      </>
    ),
  },
  surfboard: {
    bg: BLUE,
    art: (
      <>
        <path d="M6 50c6-4 10-4 14 0s8 4 13 0 9-4 13 0 8 4 12 0" fill="none" stroke={WALL} strokeWidth={3} strokeLinecap="round" />
        <ellipse cx="32" cy="30" rx="8" ry="22" transform="rotate(35 32 30)" fill={WALL} {...line} />
        <path d="M21 44l22-29" stroke={RED} strokeWidth={3} />
      </>
    ),
  },
  bike: {
    bg: YELLOW,
    art: (
      <>
        <circle cx="19" cy="41" r="9" fill="none" {...line} />
        <circle cx="45" cy="41" r="9" fill="none" {...line} />
        <path d="M19 41l9-15h12l5 15M28 26l5 15H19M33 41l7-15" fill="none" {...line} strokeWidth={2.5} />
        <path d="M25 22h7M38 21l3-3h5" fill="none" {...line} />
      </>
    ),
  },
  dog: {
    bg: ORANGE,
    art: (
      <>
        <ellipse cx="17" cy="30" rx="6" ry="11" fill={INK} transform="rotate(15 17 30)" />
        <ellipse cx="47" cy="30" rx="6" ry="11" fill={INK} transform="rotate(-15 47 30)" />
        <circle cx="32" cy="34" r="15" fill={WALL} {...line} />
        <circle cx="26" cy="31" r="2.5" fill={INK} />
        <circle cx="38" cy="31" r="2.5" fill={INK} />
        <ellipse cx="32" cy="38" rx="4" ry="3" fill={INK} />
        <path d="M32 41v3c0 2 4 3 5 0" fill="none" {...line} strokeWidth={2} />
      </>
    ),
  },
  sun: {
    bg: BLUE,
    art: (
      <>
        <path d="M32 8v7M32 49v7M8 32h7M49 32h7M15 15l5 5M44 44l5 5M49 15l-5 5M20 44l-5 5" {...line} stroke={YELLOW} strokeWidth={4} />
        <circle cx="32" cy="32" r="12" fill={YELLOW} {...line} />
        <path d="M22 30h20" {...line} />
        <rect x="23" y="29" width="8" height="5" rx="2" fill={INK} />
        <rect x="33" y="29" width="8" height="5" rx="2" fill={INK} />
        <path d="M28 38c2 2 6 2 8 0" fill="none" {...line} strokeWidth={2} />
      </>
    ),
  },
  coffee: {
    bg: GREEN,
    art: (
      <>
        <path d="M24 12c-3 3 3 5 0 8M32 10c-3 3 3 5 0 8M40 12c-3 3 3 5 0 8" fill="none" stroke={WALL} strokeWidth={2.5} strokeLinecap="round" />
        <path d="M44 31h3a6 6 0 0 1 0 12h-4" fill="none" {...line} />
        <path d="M17 25h28l-3 25a4 4 0 0 1-4 3H24a4 4 0 0 1-4-3Z" fill={WALL} {...line} />
        <path d="M18.5 33h25" stroke={ORANGE} strokeWidth={5} />
      </>
    ),
  },
}

export const AVATAR_BG = Object.fromEntries(Object.entries(DRAWINGS).map(([k, v]) => [k, v.bg])) as Record<AvatarId, string>

/** A drawn avatar in a circle. Decorative by default; pass a label when it's the only content. */
export function Avatar({ id, size = 48, label, className }: { id: AvatarId; size?: number; label?: string; className?: string }) {
  const d = DRAWINGS[id] ?? DRAWINGS['hard-hat']
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <circle cx="32" cy="32" r="30.5" fill={d.bg} stroke={INK} strokeWidth="3" />
      {d.art}
    </svg>
  )
}
