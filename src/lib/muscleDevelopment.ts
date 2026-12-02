import type { LoggedSession, LoggedSet } from '../types'
import { MUSCLE_IDS, type MuscleId } from './muscleRegistry'
import { EXERCISE_MUSCLES, musclesForExercise, type ExerciseMuscles } from './exerciseMuscleMap'
import { MUSCLE_MORPH, MUSCLE_STRENGTH } from './coachingConfig'
import { isTimedSet, setReps } from './prComputations'
import { isWorkingSet, sessionTime } from './recoveryEngine'

const DAY_MS = 86_400_000

export interface StrengthPoint {
  at: number
  e1rm: number
}

export interface ExerciseStrength {
  current: number
  baseline: number
  ratio: number
  sessions: number
  provisional: boolean
  latestAt: number
}

export interface DevelopmentEstimate {
  index: number | null
  target: number
  morph: number
  updates: number
  stale: boolean
  provisional: boolean
  exercises: { name: string; ratio: number; provisional: boolean }[]
}

export function epley(weightKg: number, reps: number): number {
  return reps === 1 ? weightKg : weightKg * (1 + reps / 30)
}

function setLoadKg(set: LoggedSet, map: ExerciseMuscles, bodyweightKg: number): number | null {
  const added = set.weightKg
  if (added != null && !(Number.isFinite(added) && added >= 0)) return null
  if (map.bodyweight == null) return added != null && added > 0 ? added : null
  if (!(Number.isFinite(bodyweightKg) && bodyweightKg > 0)) return null
  return bodyweightKg * map.bodyweight + (added ?? 0)
}

export function strengthPoints(
  sessions: LoggedSession[],
  bodyweightKg: number,
  from?: string,
): Map<string, { name: string; points: StrengthPoint[] }> {
  const since = from ? Date.parse(from) : Number.NaN
  const out = new Map<string, { name: string; points: StrengthPoint[] }>()
  for (const s of sessions) {
    if (s.status !== 'complete') continue
    const at = sessionTime(s)
    if (Number.isFinite(since) && at < since) continue
    const best = new Map<string, { name: string; e1rm: number }>()
    for (const ex of s.loggedExercises ?? []) {
      const map = musclesForExercise(ex.name)
      if (!map || map.strength === false) continue
      for (const set of ex.sets) {
        if (!isWorkingSet(set) || isTimedSet(set)) continue
        const reps = setReps(set)
        if (!(reps >= MUSCLE_STRENGTH.minReps && reps <= MUSCLE_STRENGTH.maxReps)) continue
        const load = setLoadKg(set, map, bodyweightKg)
        if (load == null || !(load > 0)) continue
        const e1rm = epley(load, Math.round(reps))
        const prev = best.get(map.key)
        if (!prev || e1rm > prev.e1rm) best.set(map.key, { name: ex.name.trim(), e1rm })
      }
    }
    for (const [key, { name, e1rm }] of best) {
      const entry = out.get(key) ?? { name, points: [] }
      entry.points.push({ at, e1rm })
      out.set(key, entry)
    }
  }
  for (const entry of out.values()) entry.points.sort((a, b) => a.at - b.at)
  return out
}

function median(values: number[]): number {
  const v = [...values].sort((a, b) => a - b)
  const mid = Math.floor(v.length / 2)
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2
}

export function exerciseStrength(points: StrengthPoint[]): ExerciseStrength {
  const latestAt = points[points.length - 1].at
  const windowStart = latestAt - MUSCLE_STRENGTH.currentWindowDays * DAY_MS
  const recent = points.filter((p) => p.at >= windowStart).slice(-MUSCLE_STRENGTH.currentSessions)
  const current = median(recent.map((p) => p.e1rm))
  const baseline = median(points.slice(0, MUSCLE_STRENGTH.baselineSessions).map((p) => p.e1rm))
  return {
    current,
    baseline,
    ratio: current / baseline,
    sessions: points.length,
    provisional: points.length < MUSCLE_STRENGTH.baselineSessions,
    latestAt,
  }
}

export function morphTarget(index: number): number {
  const t = MUSCLE_MORPH.baseline + MUSCLE_MORPH.slope * Math.log(index)
  return Number.isFinite(t) ? Math.min(Math.max(t, 0), 1) : t > 0 ? 1 : 0
}

function developmentAt(
  muscle: MuscleId,
  series: { entry: ExerciseMuscles; name: string; points: StrengthPoint[] }[],
  at: number,
) {
  let sumW = 0
  let sumWR = 0
  let provisional = true
  const exercises: DevelopmentEstimate['exercises'] = []
  for (const { entry, name, points } of series) {
    const upTo = points.filter((p) => p.at <= at)
    if (!upTo.length) continue
    const est = exerciseStrength(upTo)
    const reliability = est.provisional ? MUSCLE_STRENGTH.provisionalReliability : 1
    const history = Math.min(1, est.sessions / MUSCLE_STRENGTH.fullHistorySessions)
    const w = (entry.muscles[muscle] ?? 0) * reliability * history
    if (!(w > 0) || !Number.isFinite(est.ratio)) continue
    sumW += w
    sumWR += w * est.ratio
    if (!est.provisional) provisional = false
    exercises.push({ name, ratio: est.ratio, provisional: est.provisional })
  }
  return sumW > 0 ? { index: sumWR / sumW, provisional, exercises } : null
}

export function muscleDevelopment(
  sessions: LoggedSession[],
  bodyweightKg: number,
  now: number,
  baselineFrom?: string,
): Record<MuscleId, DevelopmentEstimate> {
  const points = strengthPoints(sessions, bodyweightKg, baselineFrom)
  const byKey = new Map(EXERCISE_MUSCLES.map((e) => [e.key, e]))
  const out = {} as Record<MuscleId, DevelopmentEstimate>
  for (const muscle of MUSCLE_IDS) {
    const series = [...points.entries()]
      .map(([key, v]) => ({ entry: byKey.get(key)!, ...v }))
      .filter((s) => (s.entry.muscles[muscle] ?? 0) > 0)
    const updates = [...new Set(series.flatMap((s) => s.points.map((p) => p.at)))].sort((a, b) => a - b)
    let morph: number = MUSCLE_MORPH.baseline
    let latest: ReturnType<typeof developmentAt> = null
    for (const at of updates) {
      latest = developmentAt(muscle, series, at)
      if (!latest) continue
      morph += MUSCLE_MORPH.smoothing * (morphTarget(latest.index) - morph)
    }
    const lastAt = updates[updates.length - 1]
    out[muscle] = {
      index: latest?.index ?? null,
      target: latest ? morphTarget(latest.index) : MUSCLE_MORPH.baseline,
      morph,
      updates: updates.length,
      stale: lastAt != null && now - lastAt > MUSCLE_STRENGTH.currentWindowDays * DAY_MS,
      provisional: latest?.provisional ?? true,
      exercises: latest?.exercises ?? [],
    }
  }
  return out
}
