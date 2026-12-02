import type { LoggedSession, LoggedSet, RecoverySpeed } from '../types'
import { MUSCLE_IDS, type MuscleId } from './muscleRegistry'
import { musclesForExercise } from './exerciseMuscleMap'
import { MUSCLE_HALF_LIFE_HOURS, MUSCLE_RECOVERY, RECOVERY_SPEED_MULTIPLIER } from './coachingConfig'
import { isTimedSet, setReps } from './prComputations'

const HOUR_MS = 3_600_000

export interface RecoveryEstimate {
  hasData: boolean
  lastTrainedAt: string | null
  residualStimulus: number
  fatigue: number
  recovery: number
  hoursToLowFatigue: number | null
  recentVolume: number
  effortKnownShare: number
  contributors: { name: string; stimulus: number; sets: number }[]
}

export function effortFactor(rir?: number): number {
  if (rir == null || !Number.isFinite(rir)) return MUSCLE_RECOVERY.unknownEffort
  const table = MUSCLE_RECOVERY.effortByRir
  return table[Math.min(Math.max(Math.round(rir), 0), table.length - 1)]
}

export function repetitionFactor(reps: number | null): number {
  if (reps == null) return MUSCLE_RECOVERY.timedSetRepFactor
  const r = Number.isFinite(reps) && reps > 0 ? reps : 0
  return Math.min(Math.max(Math.sqrt(r / MUSCLE_RECOVERY.repsPerUnit), MUSCLE_RECOVERY.repFactorMin), MUSCLE_RECOVERY.repFactorMax)
}

export function fatigueFromResidual(total: number): number {
  if (!(total > 0)) return 0
  return 1 - Math.exp(-total / MUSCLE_RECOVERY.fatigueScale)
}

export function lowFatigueResidual(): number {
  return -MUSCLE_RECOVERY.fatigueScale * Math.log(1 - MUSCLE_RECOVERY.lowFatigue)
}

export function hoursToLowFatigue(total: number, halfLifeHours: number): number {
  const target = lowFatigueResidual()
  if (!(total > target)) return 0
  return halfLifeHours * Math.log2(total / target)
}

export function effectiveHalfLife(muscle: MuscleId, speed: RecoverySpeed = 'typical'): number {
  return MUSCLE_HALF_LIFE_HOURS[muscle] / RECOVERY_SPEED_MULTIPLIER[speed]
}

export function sessionTime(s: LoggedSession): number {
  for (const iso of [s.completedAt, s.startedAt]) {
    const t = iso ? Date.parse(iso) : Number.NaN
    if (Number.isFinite(t)) return t
  }
  const [y, m, d] = (s.date ?? '').split('-').map(Number)
  const local = new Date(y, (m || 1) - 1, d || 1, 12).getTime()
  return Number.isFinite(local) ? local : 0
}

export function isWorkingSet(set: LoggedSet): boolean {
  return set.completed && !set.skipped
}

export function sessionRir(s: LoggedSession): number | undefined {
  return s.rpe != null && Number.isFinite(s.rpe) && s.rpe > 0 ? 10 - s.rpe : undefined
}

export interface MuscleHit {
  muscle: MuscleId
  at: number
  exercise: string
  stimulus: number
  sets: number
  effortKnown: boolean
}

export function muscleHits(sessions: LoggedSession[]): MuscleHit[] {
  const hits: MuscleHit[] = []
  for (const s of sessions) {
    if (s.status !== 'complete') continue
    const at = sessionTime(s)
    const rir = sessionRir(s)
    const effort = effortFactor(rir)
    for (const ex of s.loggedExercises ?? []) {
      const map = musclesForExercise(ex.name)
      if (!map) continue
      let units = 0
      let count = 0
      for (const set of ex.sets) {
        if (!isWorkingSet(set)) continue
        units += effort * repetitionFactor(isTimedSet(set) ? null : setReps(set))
        count++
      }
      if (!count) continue
      for (const [muscle, weight] of Object.entries(map.muscles) as [MuscleId, number][]) {
        hits.push({ muscle, at, exercise: ex.name.trim(), stimulus: weight * units, sets: count, effortKnown: rir != null })
      }
    }
  }
  return hits
}

export function muscleRecovery(sessions: LoggedSession[], now: number, speed: RecoverySpeed = 'typical'): Record<MuscleId, RecoveryEstimate> {
  const windowStart = now - MUSCLE_RECOVERY.windowDays * 24 * HOUR_MS
  const volumeStart = now - MUSCLE_RECOVERY.volumeDays * 24 * HOUR_MS
  const byMuscle = new Map<MuscleId, MuscleHit[]>()
  for (const hit of muscleHits(sessions)) {
    if (hit.at > now) continue
    const list = byMuscle.get(hit.muscle) ?? []
    list.push(hit)
    byMuscle.set(hit.muscle, list)
  }

  const out = {} as Record<MuscleId, RecoveryEstimate>
  for (const muscle of MUSCLE_IDS) {
    const hits = byMuscle.get(muscle) ?? []
    const halfLife = effectiveHalfLife(muscle, speed)
    let residual = 0
    let recentVolume = 0
    let windowStimulus = 0
    let knownStimulus = 0
    let last = -Infinity
    const contributors = new Map<string, { name: string; stimulus: number; sets: number }>()
    for (const h of hits) {
      last = Math.max(last, h.at)
      if (h.at < windowStart) continue
      residual += h.stimulus * 2 ** (-(now - h.at) / HOUR_MS / halfLife)
      windowStimulus += h.stimulus
      if (h.effortKnown) knownStimulus += h.stimulus
      if (h.at >= volumeStart) recentVolume += h.stimulus
      const key = h.exercise.toLowerCase()
      const c = contributors.get(key) ?? { name: h.exercise, stimulus: 0, sets: 0 }
      c.stimulus += h.stimulus
      c.sets += h.sets
      contributors.set(key, c)
    }
    const fatigue = fatigueFromResidual(residual)
    out[muscle] = {
      hasData: hits.length > 0,
      lastTrainedAt: hits.length ? new Date(last).toISOString() : null,
      residualStimulus: residual,
      fatigue,
      recovery: 100 * (1 - fatigue),
      hoursToLowFatigue: hits.length ? hoursToLowFatigue(residual, halfLife) : null,
      recentVolume,
      effortKnownShare: windowStimulus > 0 ? knownStimulus / windowStimulus : 0,
      contributors: [...contributors.values()].sort((a, b) => b.stimulus - a.stimulus),
    }
  }
  return out
}
