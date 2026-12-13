// Draws a simple building illustration from its stats, used until real photos exist.
import type { Building } from '../data/schema'
import { hashString, seededRandom } from '../game/random'
import { COLOR, LAND_USE_COLOR } from '../theme'

const INK = COLOR.ink
const WALL = COLOR.card

export function Facade({ building, className }: { building: Building; className?: string }) {
  const rand = seededRandom(hashString(building.id))
  const { stories } = building.stats
  const tower = stories > 10
  const groundY = 226
  const floors = Math.min(stories, 30)
  const floorH = Math.min(26, 190 / floors)
  const h = Math.round(floors * floorH + 18)
  const w = tower ? 96 + Math.round(rand() * 30) : 170 + Math.round(rand() * 70)
  const x = Math.round((300 - w) / 2 + (rand() - 0.5) * 30)
  const top = groundY - h
  const cols = Math.max(3, Math.floor((w - 16) / 20))
  const winW = (w - 16) / cols - 6
  const storefront = building.landUse === 'mixed-use' || building.landUse === 'commercial'
  const civic = building.landUse === 'civic'
  const healthcare = building.landUse === 'healthcare'
  const sign = Math.min(34, h - 14)
  const signX = x + w / 2 - sign / 2
  const signY = top + 8
  const neighborH = 40 + Math.round(rand() * 70)

  const windows = []
  const firstRow = storefront ? 1 : 0
  for (let r = firstRow; r < floors; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = rand() > 0.82
      windows.push(
        <rect
          key={`${r}-${c}`}
          x={x + 8 + c * (winW + 6) + 3}
          y={groundY - 6 - (r + 1) * floorH + 2}
          width={winW}
          height={Math.max(3, floorH - 5)}
          fill={lit ? LAND_USE_COLOR[building.landUse] : INK}
          opacity={lit ? 1 : 0.85}
        />,
      )
    }
  }

  return (
    <svg className={className} viewBox="0 0 300 240" preserveAspectRatio="xMidYMax slice" role="img"
      aria-label={`Illustration of ${building.name}, ${stories} ${stories === 1 ? 'story' : 'stories'}`}>
      <rect width="300" height="240" fill={LAND_USE_COLOR[building.landUse]} />
      <rect x={x < 150 ? x + w + 10 : x - 70} y={groundY - neighborH} width="60" height={neighborH} fill={INK} opacity="0.18" />
      <rect x={x} y={top} width={w} height={h} fill={WALL} />
      {tower && <rect x={x + w / 2 - 14} y={top - 14} width="28" height="14" fill={WALL} />}
      {civic && (
        <>
          <polygon points={`${x - 6},${top} ${x + w / 2},${top - 26} ${x + w + 6},${top}`} fill={WALL} />
          {Array.from({ length: 6 }, (_, i) => (
            <rect key={i} x={x + 10 + i * ((w - 26) / 5)} y={groundY - 30} width="6" height="30" fill={INK} opacity="0.5" />
          ))}
        </>
      )}
      {windows}
      {storefront && <rect x={x + 6} y={groundY - floorH - 4} width={w - 12} height={floorH} fill={INK} opacity="0.9" />}
      {healthcare && (
        // A cross sign on the wall. Purple, not red: a red cross on white is a protected emblem.
        <g data-sign="cross">
          <rect x={signX} y={signY} width={sign} height={sign} rx="3" fill={WALL} stroke={INK} strokeWidth="3" />
          <rect x={signX + sign * 0.4} y={signY + sign * 0.18} width={sign * 0.2} height={sign * 0.64} fill={LAND_USE_COLOR.healthcare} />
          <rect x={signX + sign * 0.18} y={signY + sign * 0.4} width={sign * 0.64} height={sign * 0.2} fill={LAND_USE_COLOR.healthcare} />
        </g>
      )}
      <rect x="0" y={groundY} width="300" height="14" fill={INK} />
    </svg>
  )
}
