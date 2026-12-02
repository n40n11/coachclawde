let current: (() => void) | null = null

export function setBackAction(action: () => void): () => void {
  current = action
  return () => {
    if (current === action) current = null
  }
}

export function backAction(): (() => void) | null {
  return current
}

export const EDGE = 24

export function backSwipeCommits(dx: number, ms: number, width: number): boolean {
  if (dx >= width / 3) return true
  return dx >= 40 && dx / Math.max(ms, 1) >= 0.4
}
