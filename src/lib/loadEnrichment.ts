import type { LoggedSession, LoggedSet, PlannedSession, PlannedSet, UserProfile } from '../types'
import type { StrengthEngineMode } from './coachingConfig'
import type { WeightUnit } from './units'
import { exerciseKey, exerciseMetadata } from './exerciseLoad'
import { recommendLoad, type LoadResult, type SetObservation } from './strengthEngine'

export interface EnrichOptions {
  logs: LoggedSession[]
  currentLog?: LoggedSession | null
  profile?: UserProfile
  now: Date
  unit?: WeightUnit
  mode?: StrengthEngineMode
}

export interface EnrichedSession {
  session: PlannedSession
  results: (LoadResult | null)[][]
}

type IndexedObservation = SetObservation & { setIndex: number }

const OWNER = 'self'
const PROGRAM_SESSION = /^tpl-/
const NO_PLAN_FALLBACK = new Set(['pain_or_technique_review', 'below_minimum_load', 'missed_reps_lower_load'])

export function strengthEngineMode(raw: string | undefined = import.meta.env.VITE_STRENGTH_ENGINE): StrengthEngineMode {
  return raw === 'off' || raw === 'assist' || raw === 'full' ? raw : 'shadow'
}

const repNumbers = (text: string) => (text.match(/\d+/g) ?? []).map(Number)

export function observationsFromLogs(logs: LoggedSession[], userId: string): IndexedObservation[] {
  return logs.flatMap((log) => log.status === 'skipped' ? [] : (log.loggedExercises ?? []).flatMap((ex, ei) => ex.sets.flatMap((set) => {
    if (!set.completed || set.skipped || set.weightKg == null || set.actualReps == null) return []
    const min = repNumbers(set.targetReps)[0]
    return [{
      id: `${log.id}:${ei}:${set.setIndex}`,
      userId,
      exerciseId: exerciseKey(ex.name),
      sessionId: log.id,
      performedAt: log.startedAt || `${log.date}T12:00:00`,
      actualLoadKg: set.weightKg,
      actualReps: set.actualReps,
      setType: 'working' as const,
      completed: true,
      painOrTechniqueFlag: !!log.painNotes?.trim(),
      failureFlag: min != null && set.actualReps < min,
      setIndex: set.setIndex,
    }]
  })))
}

function restricted(profile: UserProfile | undefined): boolean {
  const health = profile?.goal?.health
  if (!health) return false
  const medical = health.flags.some((f) => f !== 'injury') && !health.cleared
  return medical || Object.values(health.injuryStatus ?? {}).includes('worse')
}

const targetRir = (rpe: number | undefined) => (rpe != null && rpe >= 6 && rpe <= 10 ? 10 - rpe : undefined)

function keepsPlanWeight(r: LoadResult, mode: StrengthEngineMode): boolean {
  if (r.method === 'unsupported') return true
  return mode === 'assist' && !r.reasonCodes.some((c) => NO_PLAN_FALLBACK.has(c))
}

function withWeight(set: PlannedSet, kg: number | undefined): PlannedSet {
  if (kg === set.suggestedWeightKg) return set
  const { suggestedWeightKg: _old, ...rest } = set
  void _old
  return kg == null ? rest : { ...rest, suggestedWeightKg: kg }
}

export function enrichSessionLoads(planned: PlannedSession, opts: EnrichOptions): EnrichedSession {
  const mode = opts.mode ?? strengthEngineMode()
  if (mode === 'off' || PROGRAM_SESSION.test(planned.id) || !planned.exercises?.length) return { session: planned, results: [] }
  try {
    return enrich(planned, opts, mode)
  } catch {
    return { session: planned, results: [] }
  }
}

function enrich(planned: PlannedSession, opts: EnrichOptions, mode: StrengthEngineMode): EnrichedSession {
  const currentId = opts.currentLog?.id
  const past = new Map<string, IndexedObservation[]>()
  for (const o of observationsFromLogs(opts.logs.filter((l) => l.id !== currentId), OWNER)) past.set(o.exerciseId, [...(past.get(o.exerciseId) ?? []), o])
  const today = opts.currentLog ? observationsFromLogs([opts.currentLog], OWNER) : []
  const blocked = restricted(opts.profile)
  const results: (LoadResult | null)[][] = []

  const exercises = (planned.exercises ?? []).map((ex) => {
    const meta = exerciseMetadata(ex.name, opts.unit ?? 'kg')
    const history = past.get(meta.exerciseId) ?? []
    const row: (LoadResult | null)[] = []
    const sets = ex.sets.map((set, si) => {
      if (set.durationSeconds != null) {
        row.push(null)
        return set
      }
      const reps = repNumbers(set.reps)
      const earlier = today.filter((o) => o.exerciseId === meta.exerciseId && o.setIndex < si)
      const r = recommendLoad(
        { exerciseId: meta.exerciseId, targetReps: reps.length ? Math.max(...reps) : Number.NaN, targetRir: targetRir(set.rpe), setIndex: si },
        { userId: OWNER, now: opts.now, observations: [...history, ...earlier], metadata: meta, restricted: blocked },
      )
      row.push(r)
      return withWeight(set, r.recommendedLoadKg ?? (keepsPlanWeight(r, mode) ? set.suggestedWeightKg : undefined))
    })
    results.push(row)
    return sets.every((s, i) => s === ex.sets[i]) ? ex : { ...ex, sets }
  })

  const changed = mode !== 'shadow' && exercises.some((e, i) => e !== planned.exercises![i])
  return { session: changed ? { ...planned, exercises } : planned, results }
}

export type WeightPredictions = Pick<LoggedSet, 'plannedWeightKg' | 'engineWeightKg'>

export function weightPredictions(stored: PlannedSession, enriched: EnrichedSession | null | undefined, plannedExerciseId: string, setIndex: number): WeightPredictions {
  const ei = stored.exercises?.findIndex((e) => e.id === plannedExerciseId) ?? -1
  const set = ei >= 0 ? stored.exercises![ei].sets[setIndex] : undefined
  if (!set || set.durationSeconds != null) return {}
  const engine = enriched?.results[ei]?.[setIndex]?.recommendedLoadKg
  return {
    ...(set.suggestedWeightKg != null ? { plannedWeightKg: set.suggestedWeightKg } : {}),
    ...(engine != null ? { engineWeightKg: engine } : {}),
  }
}
