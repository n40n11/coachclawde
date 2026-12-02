export type FlickDir = 'left' | 'right' | 'up' | 'down'
export type Axis = 'x' | 'y'

export const axisOf = (dir: FlickDir): Axis => (dir === 'left' || dir === 'right' ? 'x' : 'y')
const sign = (dir: FlickDir): 1 | -1 => (dir === 'right' || dir === 'down' ? 1 : -1)

export function dragAxis(dx: number, dy: number): Axis {
  return Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y'
}

export function dirAlong(axis: Axis, d: number): FlickDir {
  return axis === 'x' ? (d >= 0 ? 'right' : 'left') : (d >= 0 ? 'down' : 'up')
}

export function flickCommits(axis: Axis, d: number, ms: number, allowed: readonly FlickDir[]): FlickDir | null {
  const dir = dirAlong(axis, d)
  return allowed.includes(dir) && swipeCommits(d, ms, sign(dir)) ? dir : null
}

export const DRAG_SLOP = 8

export function swipeCommits(dx: number, ms: number, dir: 1 | -1): boolean {
  const along = dx * dir
  if (along >= 64) return true
  const speed = along / Math.max(ms, 1)
  return along >= 16 && speed >= 0.3
}

export function rubberBand(dx: number, limit: number): number {
  const a = Math.abs(dx)
  if (a <= limit) return dx
  return Math.sign(dx) * (limit + (a - limit) * 0.25)
}
