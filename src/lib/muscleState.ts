import type { LoggedSession, MuscleProfilePrefs } from '../types'
import { MUSCLE_IDS, type MuscleId } from './muscleRegistry'
import { MUSCLE_ALGORITHM_VERSION, MUSCLE_RECOVERY } from './coachingConfig'
import { muscleRecovery } from './recoveryEngine'
import { muscleDevelopment } from './muscleDevelopment'
import { unmappedExercises } from './exerciseMuscleMap'

export type FatigueBand = 'no-data' | 'low' | 'mild' | 'moderate' | 'high'
export type Confidence = 'none' | 'low' | 'medium' | 'high'

export interface MuscleState {
  muscleId: MuscleId
  status: FatigueBand
  lastTrainedAt: string | null
  effectiveTrainingVolume: number
  currentStrengthIndex: number | null
  developmentIndex: number | null
  morphInfluence: number
  residualStimulus: number
  fatigueScore: number | null
  recoveryPercentage: number | null
  estimatedRecoveryHours: number | null
  confidence: Confidence
  confidenceNotes: string[]
  contributingExercises: { name: string; sets: number; share: number }[]
  strengthExercises: { name: string; ratio: number; provisional: boolean }[]
  calculatedAt: string
  algorithmVersion: string
}

export interface MuscleStateInput {
  sessions: LoggedSession[]
  now: number
  bodyweightKg: number
  prefs?: MuscleProfilePrefs
}

export function fatigueBand(fatigue: number | null): FatigueBand {
  if (fatigue == null) return 'no-data'
  if (fatigue <= MUSCLE_RECOVERY.lowFatigue) return 'low'
  if (fatigue < MUSCLE_RECOVERY.mildFatigue) return 'mild'
  if (fatigue < MUSCLE_RECOVERY.highFatigue) return 'moderate'
  return 'high'
}

export const BAND_LABEL: Record<FatigueBand, string> = {
  'no-data': 'No data yet',
  low: 'Low fatigue',
  mild: 'Mild fatigue',
  moderate: 'Moderate fatigue',
  high: 'High fatigue',
}

export const CONFIDENCE_NOTE = {
  noEffort: 'No session RPE logged, so effort is assumed average.',
  provisional: 'Strength baseline still forming (needs 3 sessions of a lift).',
  noStrength: 'No weighted sets of 1–10 reps for this muscle yet.',
  stale: 'No qualifying lifts for 6 weeks: size kept as it was.',
} as const

export function computeMuscleStates({ sessions, now, bodyweightKg, prefs }: MuscleStateInput): {
  muscles: MuscleState[]
  unmapped: string[]
} {
  const recovery = muscleRecovery(sessions, now, prefs?.recoverySpeed ?? 'typical')
  const development = muscleDevelopment(sessions, bodyweightKg, now, prefs?.baselineFrom)
  const calculatedAt = new Date(now).toISOString()

  const muscles = MUSCLE_IDS.map((muscleId): MuscleState => {
    const r = recovery[muscleId]
    const d = development[muscleId]
    const notes: string[] = []
    if (r.hasData && r.effortKnownShare < 0.5 && r.residualStimulus > 0) notes.push(CONFIDENCE_NOTE.noEffort)
    if (r.hasData && d.index == null) notes.push(CONFIDENCE_NOTE.noStrength)
    else if (d.index != null && d.provisional) notes.push(CONFIDENCE_NOTE.provisional)
    if (d.stale) notes.push(CONFIDENCE_NOTE.stale)
    const confidence: Confidence = !r.hasData ? 'none' : notes.length === 0 ? 'high' : notes.length === 1 ? 'medium' : 'low'
    const total = r.contributors.reduce((n, c) => n + c.stimulus, 0)
    return {
      muscleId,
      status: fatigueBand(r.hasData ? r.fatigue : null),
      lastTrainedAt: r.lastTrainedAt,
      effectiveTrainingVolume: r.recentVolume,
      currentStrengthIndex: d.stale ? null : d.index,
      developmentIndex: d.index,
      morphInfluence: d.morph,
      residualStimulus: r.residualStimulus,
      fatigueScore: r.hasData ? r.fatigue : null,
      recoveryPercentage: r.hasData ? r.recovery : null,
      estimatedRecoveryHours: r.hoursToLowFatigue,
      confidence,
      confidenceNotes: r.hasData ? notes : [],
      contributingExercises: r.contributors.slice(0, 4).map((c) => ({ name: c.name, sets: c.sets, share: total > 0 ? c.stimulus / total : 0 })),
      strengthExercises: d.exercises,
      calculatedAt,
      algorithmVersion: MUSCLE_ALGORITHM_VERSION,
    }
  })

  const names = sessions
    .filter((s) => s.status === 'complete')
    .flatMap((s) => (s.loggedExercises ?? []).filter((e) => e.sets.some((x) => x.completed)).map((e) => e.name))
  return { muscles, unmapped: unmappedExercises(names) }
}

export function recoverySummary(muscles: MuscleState[]) {
  const counts: Record<FatigueBand, number> = { 'no-data': 0, low: 0, mild: 0, moderate: 0, high: 0 }
  let mostFatigued: MuscleState | undefined
  for (const m of muscles) {
    counts[m.status]++
    if (m.fatigueScore != null && m.fatigueScore > 0 && (!mostFatigued || m.fatigueScore > mostFatigued.fatigueScore!)) mostFatigued = m
  }
  return { counts, mostFatigued }
}
