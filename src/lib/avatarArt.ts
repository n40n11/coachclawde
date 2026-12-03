import { CRAB_COLS, CRAB_PALETTE, CRAB_ROWS, crabCells } from './crabArt'
import type { Rating } from '../types'

export type HeadbandId = 'classic' | 'red' | 'blue' | 'green' | 'yellow' | 'purple' | 'pink' | 'black'

export interface Headband {
  id: HeadbandId
  label: string
  band: string
  stripe: string
}

export const HEADBANDS: readonly Headband[] = [
  { id: 'classic', label: 'Classic white', band: CRAB_PALETTE.B, stripe: CRAB_PALETTE.S },
  { id: 'red', label: 'Red', band: '#e5484d', stripe: '#a8282d' },
  { id: 'blue', label: 'Blue', band: '#3e8ef7', stripe: '#1f5fbf' },
  { id: 'green', label: 'Green', band: '#46a758', stripe: '#2a7a3b' },
  { id: 'yellow', label: 'Yellow', band: '#f5c542', stripe: '#c9971b' },
  { id: 'purple', label: 'Purple', band: '#8e6cf0', stripe: '#5f43c0' },
  { id: 'pink', label: 'Pink', band: '#f07cc0', stripe: '#c04c92' },
  { id: 'black', label: 'Black', band: '#1f1f1f', stripe: '#5a5a5a' },
]

export const DEFAULT_HEADBAND: HeadbandId = 'classic'

export function isHeadbandId(value: unknown): value is HeadbandId {
  return HEADBANDS.some((h) => h.id === value)
}

export function readHeadband(value: unknown): HeadbandId {
  return isHeadbandId(value) ? value : DEFAULT_HEADBAND
}

export function headbandById(id: HeadbandId): Headband {
  return HEADBANDS.find((h) => h.id === id) ?? HEADBANDS[0]
}

export type Expression = 'neutral' | Rating

export interface ArtRect {
  x: number
  y: number
  w: number
  h: number
  fill: string
}

export const ART_UNIT = 4
export const ART_WIDTH = CRAB_COLS * 2
export const ART_HEIGHT = CRAB_ROWS * 2

const EYE = CRAB_PALETTE.E
const BODY = CRAB_PALETTE.C
const SWEAT = '#7cc5ff'

type Feature = [x: number, y: number, w: number, h: number]

const ROUND_EYES: Feature[] = [[8, 14, 2, 2], [16, 14, 2, 2]]
const HAPPY_EYES: Feature[] = [[8, 15, 1, 1], [9, 14, 1, 1], [10, 15, 1, 1], [16, 15, 1, 1], [17, 14, 1, 1], [18, 15, 1, 1]]
const SLIT_EYES: Feature[] = [[7, 15, 3, 1], [16, 15, 3, 1]]

const FACES: Record<Rating, { eyes: Feature[]; mouth: Feature[]; sweat?: boolean }> = {
  1: { eyes: SLIT_EYES, mouth: [[11, 17, 4, 1], [10, 18, 1, 2], [15, 18, 1, 2]], sweat: true },
  2: { eyes: ROUND_EYES, mouth: [[11, 17, 4, 1], [10, 18, 1, 1], [15, 18, 1, 1]] },
  3: { eyes: ROUND_EYES, mouth: [[11, 18, 4, 1]] },
  4: { eyes: ROUND_EYES, mouth: [[10, 17, 1, 1], [15, 17, 1, 1], [11, 18, 4, 1]] },
  5: { eyes: HAPPY_EYES, mouth: [[10, 17, 6, 1], [11, 18, 4, 1]] },
}

function rect([x, y, w, h]: Feature, fill: string): ArtRect {
  return { x, y, w, h, fill }
}

export function clawdeArt(headband: HeadbandId, expression: Expression = 'neutral'): ArtRect[] {
  const { band, stripe } = headbandById(headband)
  const face = expression === 'neutral' ? null : FACES[expression]
  const base = crabCells().map(({ x, y, fill }) => {
    let colour = fill
    if (y === 4 || y === 6) colour = band
    else if (y === 5) colour = stripe
    else if (face && fill === EYE) colour = BODY
    return { x: x * 2, y: y * 2, w: 2, h: 2, fill: colour }
  })
  if (!face) return base
  const features = [...face.eyes, ...face.mouth].map((f) => rect(f, EYE))
  const sweat = face.sweat ? [rect([20, 16, 2, 3], SWEAT)] : []
  return [...base, ...features, ...sweat]
}
