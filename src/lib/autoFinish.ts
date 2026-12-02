import type { LoggedExercise } from '../types'
import { nextOpenSet } from './exerciseOrder'

export const AUTO_FINISH_GRACE_MS = 15_000

export function graceOver(startedAt: number, now: number): boolean {
  return now - startedAt >= AUTO_FINISH_GRACE_MS
}

export interface Touch {
  exerciseIdx?: number
  setIndex?: number
}

export function autoFinishTarget(
  exercises: LoggedExercise[],
  touch: Touch,
  preferIdx: number,
): { exerciseIdx: number; setIndex: number } | null {
  const { exerciseIdx: e, setIndex: i } = touch
  if (e != null && i != null) {
    const set = exercises[e]?.sets[i]
    if (set && !set.completed && !set.skipped) return { exerciseIdx: e, setIndex: i }
  }
  return nextOpenSet(exercises, e ?? preferIdx)
}
