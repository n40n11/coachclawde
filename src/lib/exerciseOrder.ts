import type { LoggedExercise } from '../types'

export const isStarted = (ex: LoggedExercise) => ex.sets.some((s) => s.completed)

export function reorderByIds(exercises: LoggedExercise[], ids: string[]): LoggedExercise[] {
  const byId = new Map(exercises.map((e) => [e.plannedExerciseId, e]))
  const out = ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []))
  return [...out, ...exercises.filter((e) => !ids.includes(e.plannedExerciseId))]
}

export function promoteStarted(exercises: LoggedExercise[], idx: number): LoggedExercise[] {
  const ex = exercises[idx]
  if (!ex || isStarted(ex)) return exercises
  const target = exercises.findIndex((e, i) => i < idx && !isStarted(e))
  if (target === -1) return exercises
  const next = [...exercises]
  next.splice(idx, 1)
  next.splice(target, 0, ex)
  return next
}

export function nextOpenSet(exercises: LoggedExercise[], preferIdx: number): { exerciseIdx: number; setIndex: number } | null {
  const open = (ex: LoggedExercise | undefined) => ex?.sets.findIndex((s) => !s.completed && !s.skipped) ?? -1
  const preferred = open(exercises[preferIdx])
  if (preferred >= 0) return { exerciseIdx: preferIdx, setIndex: preferred }
  for (let i = 0; i < exercises.length; i++) {
    const s = open(exercises[i])
    if (s >= 0) return { exerciseIdx: i, setIndex: s }
  }
  return null
}
