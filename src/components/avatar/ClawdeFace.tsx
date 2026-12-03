import { useMemo } from 'react'
import { ART_HEIGHT, ART_UNIT, ART_WIDTH, clawdeArt, type Expression, type HeadbandId } from '../../lib/avatarArt'

const BLEED = 0.2
const FACE_BOX = { x: 3, y: 6, side: 20 }

export function ClawdeFace({ headband, expression = 'neutral', size = 32, crop = 'full', className = '' }: {
  headband: HeadbandId
  expression?: Expression
  size?: number
  crop?: 'full' | 'face'
  className?: string
}) {
  const rects = useMemo(() => clawdeArt(headband, expression), [headband, expression])
  const pad = 2
  const full = ART_WIDTH + pad * 2
  const box = crop === 'face' ? FACE_BOX : { x: -pad, y: (ART_HEIGHT - full) / 2, side: full }
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox={`${box.x * ART_UNIT} ${box.y * ART_UNIT} ${box.side * ART_UNIT} ${box.side * ART_UNIT}`}
      className={`shrink-0 ${className}`}
      shapeRendering="crispEdges"
    >
      {rects.map((r, i) => (
        <rect
          key={i}
          x={r.x * ART_UNIT - BLEED / 2}
          y={r.y * ART_UNIT - BLEED / 2}
          width={r.w * ART_UNIT + BLEED}
          height={r.h * ART_UNIT + BLEED}
          fill={r.fill}
        />
      ))}
    </svg>
  )
}
