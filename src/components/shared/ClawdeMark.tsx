import { crabCells } from '../../lib/crabArt'

interface ClawdeMarkProps {
  size?: number
  className?: string
  idle?: boolean
  cheer?: boolean
  sweat?: boolean
  label?: string
}

const CELL = 8
const BLEED = 0.4
const CELLS = crabCells()

export function ClawdeMark({ size = 40, className = '', idle = true, cheer = false, sweat = false, label }: ClawdeMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="-6 -6 116 110"
      fill="none"
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      className={`overflow-visible ${className}`}
    >
      <g
        className={`${idle ? 'clawde-bob' : ''} ${cheer ? 'clawde-cheer' : ''}`}
        style={{ transformOrigin: '52px 48px' }}
      >
        {CELLS.map((c, i) => (
          <rect
            key={i}
            x={c.x * CELL - BLEED / 2}
            y={c.y * CELL - BLEED / 2}
            width={CELL + BLEED}
            height={CELL + BLEED}
            fill={c.fill}
          />
        ))}
      </g>

      {sweat && (
        <g className="clawde-sweat" style={{ transformOrigin: '100px 52px' }}>
          <rect x="96" y="50" width="8" height="9" fill="#7cc5ff" />
          <rect x="97.6" y="51.6" width="2.6" height="2.6" fill="#bfe2ff" />
        </g>
      )}
    </svg>
  )
}
