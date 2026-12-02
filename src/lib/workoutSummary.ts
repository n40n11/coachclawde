import type { LoggedSession } from '../types'
import { toWeight, type WeightUnit } from './units'
import { isBetterSet, isTimedSet, liftKey, setReps } from './prComputations'

export interface NewPB {
  name: string
  weightKg: number
  reps: number
  previousKg: number
}

export interface WorkoutSummary {
  title: string
  date: string
  durationSeconds: number
  finishedAt: string
  totalVolumeKg: number
  exercises: number
  sets: number
  reps: number
  pbs: NewPB[]
  lines: { name: string; sets: number; bestKg?: number; bestReps: number; seconds?: number }[]
}


export function summarizeWorkout(session: LoggedSession, history: LoggedSession[], finishedAt: Date = new Date()): WorkoutSummary {
  let totalVolumeKg = 0
  let sets = 0
  let reps = 0
  let exercises = 0
  const bestHere = new Map<string, { name: string; weightKg: number; reps: number }>()
  const lines: WorkoutSummary['lines'] = []

  for (const ex of session.loggedExercises ?? []) {
    const done = ex.sets.filter((s) => s.completed)
    if (done.length) {
      exercises++
      const line: WorkoutSummary['lines'][number] = { name: ex.name, sets: done.length, bestReps: 0 }
      for (const set of done) {
        if (isTimedSet(set)) {
          line.seconds = Math.max(line.seconds ?? 0, set.actualSeconds)
          continue
        }
        const r = setReps(set)
        const kg = set.weightKg ?? 0
        if (isBetterSet({ weightKg: kg, reps: r }, { weightKg: line.bestKg ?? 0, reps: line.bestReps })) {
          line.bestKg = kg || undefined
          line.bestReps = r
        }
      }
      lines.push(line)
    }
    for (const set of done) {
      sets++
      if (isTimedSet(set)) continue
      const r = setReps(set)
      reps += r
      if (set.weightKg) {
        totalVolumeKg += set.weightKg * r
        const candidate = { name: ex.name, weightKg: set.weightKg, reps: r }
        if (isBetterSet(candidate, bestHere.get(liftKey(ex.name)))) bestHere.set(liftKey(ex.name), candidate)
      }
    }
  }

  const bestBefore = new Map<string, number>()
  for (const s of history) {
    if (s.id === session.id || s.status !== 'complete') continue
    for (const ex of s.loggedExercises ?? []) {
      for (const set of ex.sets) {
        if (!set.completed || !set.weightKg) continue
        const k = liftKey(ex.name)
        bestBefore.set(k, Math.max(bestBefore.get(k) ?? 0, set.weightKg))
      }
    }
  }

  const pbs: NewPB[] = []
  for (const [k, best] of bestHere) {
    const prev = bestBefore.get(k)
    if (prev != null && best.weightKg > prev) pbs.push({ ...best, previousKg: prev })
  }
  pbs.sort((a, b) => b.weightKg - a.weightKg)

  const start = Date.parse(session.startedAt)
  const end = session.completedAt ? Date.parse(session.completedAt) : finishedAt.getTime()
  const endISO = new Date(end).toISOString()
  const durationSeconds = Number.isNaN(start) || end < start ? 0 : Math.round((end - start) / 1000)

  return {
    title: session.title,
    date: session.date,
    durationSeconds,
    finishedAt: endISO,
    totalVolumeKg: Math.round(totalVolumeKg),
    exercises,
    sets,
    reps,
    pbs,
    lines,
  }
}

export function formatElapsed(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

export function formatWorkoutTime(seconds: number): string {
  const m = Math.round(seconds / 60)
  if (m < 1) return '<1 m'
  if (m < 60) return `${m} m`
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} m`
}

export function formatVolume(kg: number, unit: WeightUnit): string {
  const v = toWeight(kg, unit)
  if (unit === 'kg' && v >= 10000) return `${(v / 1000).toFixed(1)} t`
  return `${Math.round(v).toLocaleString('en-GB')} ${unit}`
}

export function formatVolumeCompact(kg: number, unit: WeightUnit): string {
  const v = Math.round(toWeight(kg, unit))
  if (v < 1000) return `${v}${unit}`
  return unit === 'kg' ? `${+(v / 1000).toFixed(1)}t` : `${+(v / 1000).toFixed(1)}k${unit}`
}
