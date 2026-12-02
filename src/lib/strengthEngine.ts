import { STRENGTH_ENGINE } from './coachingConfig'
import { loadAtOrBelow, loadBelow, type ExerciseMetadata, type LoadSemantics } from './exerciseLoad'

export interface SetObservation {
  id: string
  userId: string
  exerciseId: string
  equipmentKey?: string
  sessionId: string
  performedAt: string
  actualLoadKg: number
  actualReps: number
  actualRir?: number
  setType: 'working' | 'warmup' | 'other'
  completed: boolean
  painOrTechniqueFlag?: boolean
  failureFlag?: boolean
}

export interface LoadRequest {
  exerciseId: string
  equipmentKey?: string
  targetReps: number
  targetRir?: number
  setIndex: number
}

export type LoadMethod = 'direct_history' | 'exercise_transfer'
  | 'population_conditional' | 'population_only'
  | 'manual_calibration' | 'unsupported'

export interface LoadResult {
  exerciseId: string
  recommendedLoadKg: number | null
  estimated1RmKg: number | null
  workingLoadIntervalKg: [number, number] | null
  intervalStatus: 'calibrated' | 'provisional' | 'unavailable'
  loadSemantics: LoadSemantics
  method: LoadMethod
  confidence: 'high' | 'medium' | 'low' | 'unknown'
  reasonCodes: string[]
  evidenceSetIds: string[]
  requiresCalibration: boolean
  modelVersion: string
  shadow?: LoadResult[]
}

export interface Estimator {
  method: Exclude<LoadMethod, 'direct_history' | 'manual_calibration' | 'unsupported'>
  validated: boolean
  enabled: boolean
  estimate: (request: LoadRequest, ctx: EngineContext, meta: ExerciseMetadata) => LoadResult | null
}

export interface EngineContext {
  userId: string
  now: Date
  observations: SetObservation[]
  metadata: ExerciseMetadata
  directHistory?: boolean
  restricted?: boolean
  estimators?: Estimator[]
}

interface SessionEvidence {
  id: string
  time: number
  sets: SetObservation[]
}

const DAY_MS = 86_400_000

export const strengthFromSet = (loadKg: number, reps: number, rir: number) => loadKg * (1 + (reps + rir) / 30)
export const candidateLoadKg = (strengthKg: number, reps: number, rir: number) => strengthKg / (1 + (reps + rir) / 30)

const inRange = (x: number, [lo, hi]: readonly [number, number]) => x >= lo && x <= hi
const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
const succeeded = (s: SetObservation) => !s.painOrTechniqueFlag && !s.failureFlag
const maxLoad = (sets: SetObservation[]) => Math.max(...sets.map((s) => s.actualLoadKg))

function result(req: LoadRequest, meta: ExerciseMetadata, patch: Partial<LoadResult>): LoadResult {
  return {
    exerciseId: req.exerciseId,
    recommendedLoadKg: null,
    estimated1RmKg: null,
    workingLoadIntervalKg: null,
    intervalStatus: 'unavailable',
    loadSemantics: meta.loadSemantics,
    method: 'manual_calibration',
    confidence: 'unknown',
    reasonCodes: [],
    evidenceSetIds: [],
    requiresCalibration: true,
    modelVersion: STRENGTH_ENGINE.modelVersion,
    ...patch,
  }
}

function eligible(o: SetObservation, req: LoadRequest, ctx: EngineContext, meta: ExerciseMetadata): boolean {
  const t = Date.parse(o.performedAt)
  const age = ctx.now.getTime() - t
  return o.userId === ctx.userId
    && o.exerciseId === req.exerciseId
    && o.completed
    && o.setType === 'working'
    && Number.isFinite(o.actualLoadKg) && o.actualLoadKg > 0
    && Number.isInteger(o.actualReps) && o.actualReps > 0
    && (o.actualRir == null || (Number.isFinite(o.actualRir) && o.actualRir >= 0))
    && Number.isFinite(t) && age >= 0 && age <= STRENGTH_ENGINE.historyWindowDays * DAY_MS
    && (!meta.requiresEquipmentKey || o.equipmentKey === req.equipmentKey)
}

function bySession(obs: SetObservation[]): SessionEvidence[] {
  const map = new Map<string, SessionEvidence>()
  for (const o of obs) {
    const s = map.get(o.sessionId) ?? { id: o.sessionId, time: -Infinity, sets: [] }
    s.sets.push(o)
    s.time = Math.max(s.time, Date.parse(o.performedAt))
    map.set(o.sessionId, s)
  }
  return [...map.values()].sort((a, b) => b.time - a.time || byId(a, b))
}

function median(xs: number[]): number {
  const v = [...xs].sort((a, b) => a - b)
  const m = Math.floor(v.length / 2)
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2
}

function weightedMedian(entries: { value: number; weight: number }[]): number {
  const v = [...entries].sort((a, b) => a.value - b.value)
  const half = v.reduce((t, e) => t + e.weight, 0) / 2
  let run = 0
  for (const e of v) {
    run += e.weight
    if (run >= half) return e.value
  }
  return v[v.length - 1].value
}

function epleyStrength(req: LoadRequest, sessions: SessionEvidence[], now: number) {
  const { rirRange, effectiveRepsRange, recencyHalfLifeDays } = STRENGTH_ENGINE
  const tr = req.targetRir
  if (tr == null || !inRange(tr, rirRange) || !inRange(req.targetReps + tr, effectiveRepsRange)) return null
  const perSession = sessions
    .map((s) => ({
      s,
      sets: s.sets.filter((o) => succeeded(o) && o.actualRir != null && inRange(o.actualRir, rirRange) && inRange(o.actualReps + o.actualRir, effectiveRepsRange)),
    }))
    .filter((x) => x.sets.length)
    .map(({ s, sets }) => ({
      sets,
      value: median(sets.map((o) => Math.log(o.actualLoadKg) + Math.log(1 + (o.actualReps + o.actualRir!) / 30))),
      weight: 2 ** (-Math.max(0, now - s.time) / DAY_MS / recencyHalfLifeDays),
    }))
  if (!perSession.length) return null
  return {
    strength: Math.exp(weightedMedian(perSession)),
    sessionStrengths: perSession.map((p) => Math.exp(p.value)),
    evidence: perSession.flatMap((p) => p.sets.map((o) => o.id)),
  }
}

function directHistory(req: LoadRequest, ctx: EngineContext, meta: ExerciseMetadata): LoadResult {
  const obs = ctx.observations.filter((o) => eligible(o, req, ctx, meta)).sort(byId)
  if (!obs.length) return result(req, meta, { reasonCodes: ['no_history'] })
  const loads = [...new Set([...(meta.availableLoadsKg ?? []), ...obs.map((o) => o.actualLoadKg)])].sort((a, b) => a - b)
  meta = { ...meta, availableLoadsKg: loads }
  const sessions = bySession(obs)
  const latest = sessions[0]
  if (latest.sets.some((s) => s.painOrTechniqueFlag)) {
    return result(req, meta, { reasonCodes: ['pain_or_technique_review'], evidenceSetIds: latest.sets.map((s) => s.id) })
  }

  const reasons: string[] = []
  const struggled = latest.sets.filter((s) => s.failureFlag)
  const comparableSession = sessions.find((s) => s.sets.some((o) => succeeded(o) && o.actualReps >= req.targetReps))
  const comparable = comparableSession?.sets.filter((o) => succeeded(o) && o.actualReps >= req.targetReps) ?? []
  let cap: number
  if (struggled.length) {
    const lower = loadBelow(meta, Math.min(...struggled.map((s) => s.actualLoadKg)))
    if (lower == null) return result(req, meta, { reasonCodes: ['missed_reps_lower_load', 'below_minimum_load'], evidenceSetIds: struggled.map((s) => s.id) })
    cap = lower
    reasons.push('missed_reps_lower_load')
  } else {
    const latestOk = latest.sets.filter(succeeded)
    cap = comparable.length ? maxLoad(comparable) : latestOk.length ? maxLoad(latestOk) : Infinity
  }

  const epley = epleyStrength(req, sessions, ctx.now.getTime())
  let candidate: number
  let patch: Partial<LoadResult>
  if (epley) {
    if (!Number.isFinite(epley.strength)) return result(req, meta, { reasonCodes: ['estimator_non_finite'] })
    const raw = candidateLoadKg(epley.strength, req.targetReps, req.targetRir!)
    candidate = Math.min(raw, cap)
    if (raw > cap && !struggled.length) reasons.push('capped_at_recent_load')
    const perSession = epley.sessionStrengths.map((s) => Math.min(candidateLoadKg(s, req.targetReps, req.targetRir!), cap))
    const n = epley.sessionStrengths.length
    patch = {
      estimated1RmKg: epley.strength,
      evidenceSetIds: [...epley.evidence].sort(),
      confidence: n >= 3 ? 'high' : n === 2 ? 'medium' : 'low',
      ...(n >= 2 ? { workingLoadIntervalKg: [Math.min(...perSession), Math.max(...perSession)] as [number, number], intervalStatus: 'provisional' as const } : {}),
    }
    reasons.unshift('epley_history')
  } else if (struggled.length) {
    candidate = cap
    patch = { evidenceSetIds: struggled.map((s) => s.id), confidence: 'low' }
  } else if (comparable.length) {
    candidate = cap
    const recent = ctx.now.getTime() - comparableSession!.time <= STRENGTH_ENGINE.recencyHalfLifeDays * DAY_MS
    patch = { evidenceSetIds: comparable.map((s) => s.id), confidence: recent ? 'medium' : 'low' }
    reasons.push('comparable_reference')
  } else {
    return result(req, meta, { reasonCodes: ['no_comparable_reference'] })
  }

  if (!Number.isFinite(candidate)) return result(req, meta, { reasonCodes: ['estimator_non_finite'] })
  const load = loadAtOrBelow(meta, candidate)
  if (load == null) return result(req, meta, { ...patch, confidence: 'unknown', reasonCodes: [...reasons, 'below_minimum_load'] })
  if (ctx.restricted) reasons.push('escalation_blocked')
  return result(req, meta, { ...patch, method: 'direct_history', recommendedLoadKg: load, requiresCalibration: false, reasonCodes: reasons })
}

function usable(r: LoadResult | null, meta: ExerciseMetadata): LoadResult | null {
  if (!r || r.recommendedLoadKg == null || !Number.isFinite(r.recommendedLoadKg)) return null
  const load = loadAtOrBelow(meta, r.recommendedLoadKg)
  return load == null ? null : { ...r, recommendedLoadKg: load, requiresCalibration: false }
}

function run(req: LoadRequest, ctx: EngineContext): LoadResult {
  const meta = ctx.metadata
  if (!meta.autoLoadSupported) return result(req, meta, { method: 'unsupported', requiresCalibration: false, reasonCodes: ['unsupported_load_semantics'] })
  if (!Number.isInteger(req.targetReps) || req.targetReps <= 0) return result(req, meta, { reasonCodes: ['no_target_reps'] })

  const direct = ctx.directHistory === false
    ? result(req, meta, { reasonCodes: ['direct_history_disabled'] })
    : directHistory(req, ctx, meta)
  const outputs = (ctx.estimators ?? []).map((e) => ({ e, r: e.estimate(req, ctx, meta) }))
  const blocked = direct.recommendedLoadKg != null || direct.reasonCodes.includes('pain_or_technique_review')
  const chosen = blocked ? undefined : outputs.find(({ e, r }) => e.validated && e.enabled && usable(r, meta))
  const shadow = outputs.filter((o) => o !== chosen && o.r).map((o) => o.r!)
  const picked = chosen ? usable(chosen.r, meta)! : direct
  return shadow.length ? { ...picked, shadow } : picked
}

export function recommendLoad(request: LoadRequest, ctx: EngineContext): LoadResult {
  try {
    const r = run(request, ctx)
    const finite = (x: number | null) => x == null || Number.isFinite(x)
    if (finite(r.recommendedLoadKg) && finite(r.estimated1RmKg)) return r
    return result(request, ctx.metadata, { reasonCodes: ['estimator_non_finite'] })
  } catch {
    return result(request, ctx.metadata, { reasonCodes: ['estimator_error'] })
  }
}
