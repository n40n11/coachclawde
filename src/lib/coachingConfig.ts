import type { Effort } from '../types'
import type { MuscleId } from './muscleRegistry'

export const EVENT_METERS = {
  '5k': 5000,
  '10k': 10000,
  half: 21097.5,
  marathon: 42195,
} as const

export type RunVolume = 'none' | 'low' | 'mid' | 'high' | 'vhigh'

export const RUN_VOLUME_KM: Record<RunVolume, [number, number]> = {
  none: [0, 0],
  low: [0, 10],
  mid: [10, 25],
  high: [25, 50],
  vhigh: [50, 80],
}

export const MIN_WEEKS: Partial<Record<'5k' | '10k' | 'half' | 'marathon', Record<RunVolume, number>>> = {
  '5k': { none: 8, low: 6, mid: 4, high: 4, vhigh: 4 },
  '10k': { none: 10, low: 8, mid: 6, high: 4, vhigh: 4 },
  half: { none: 16, low: 12, mid: 8, high: 6, vhigh: 6 },
  marathon: { none: 20, low: 18, mid: 18, high: 14, vhigh: 12 },
}

export const AMBITION_PCT_PER_WEEK = { realistic: 0.5, ambitious: 1 } as const

export const STEPPING_STONE_PCT_PER_WEEK = 0.5

export const FAT_LOSS_PCT_PER_WEEK: [number, number] = [0.5, 1]

export const ZONE_VDOT_FRACTION = {
  easy: [0.74, 0.65] as [number, number],
  steady: 0.76,
  marathon: 0.8,
  threshold: 0.88,
  interval: 0.98,
  repetition: 1.05,
} as const

export const DEFAULT_RUN_PACE_S_PER_KM: Record<Effort, number> = {
  recovery: 450,
  easy: 400,
  steady: 370,
  marathon: 350,
  threshold: 330,
  interval: 300,
  repetition: 285,
  sprint: 260,
}

export const MODALITY_SPEED_FACTOR = { run: 1, row: 1.25, bike: 2.6, swim: 0.3, other: 1 } as const

export const EFFORT_FEEL: Record<Effort, { rpe: string; feel: string }> = {
  recovery: { rpe: 'RPE 2', feel: 'very easy, just keep moving' },
  easy: { rpe: 'RPE 3–4', feel: 'you can talk in full sentences' },
  steady: { rpe: 'RPE 5', feel: 'comfortable, a few words at a time' },
  marathon: { rpe: 'RPE 6', feel: 'controlled, short sentences' },
  threshold: { rpe: 'RPE 7', feel: 'comfortably hard, a few words' },
  interval: { rpe: 'RPE 8–9', feel: 'hard, can only say a word or two' },
  repetition: { rpe: 'RPE 9', feel: 'fast and relaxed, short and sharp' },
  sprint: { rpe: 'RPE 10', feel: 'flat out' },
}

export const TAPER_WEEKS: Record<string, number> = {
  '5k': 1, '10k': 1, half: 2, marathon: 3, trail: 2, tri: 2, sportive: 1, hyrox: 1, other: 1,
}

export function peakWeeks(totalWeeks: number): number {
  return totalWeeks >= 12 ? 4 : totalWeeks >= 8 ? 2 : 1
}

export const BASE_SHARE = 0.45

export const DELOAD_EVERY_WEEKS = 4

export const DEFAULT_BLOCK_WEEKS = 12
export const BEGINNER_BLOCK_WEEKS = 8
export const MAX_BLOCK_WEEKS = 30

export const PROGRAM_FIT = {
  activityMatch: 3,
  activityNear: 1,
  activityFar: -2,
  daysIdeal: 3,
  daysInRange: 2,
  daysOutOfRange: -3,
  tooLongBy: 10,
  tooLong: -2,
  allOutWhenCareful: -4,
  balanced: 1,
  goalMatch: 2,
  bestKit: 2,
  olderAdultsFit: 3,
  olderAdultsMinAge: 60,
  olderAdultsTooYoung: -4,
  olderAdultsYoungAge: 50,
  carefulAge: 65,
} as const

export const TRAINING_MAX_PCT = 0.9
export const TRAINING_MAX_LOOKBACK_DAYS = 90
export const STARTING_RESERVE_REPS = 2
export const WARMUP_RAMP: [number, number][] = [[8, 0.5], [5, 0.7], [3, 0.85]]

export const MUSCLE_ALGORITHM_VERSION = 'muscle-profile-1'

export const MUSCLE_RECOVERY = {
  windowDays: 21,
  effortByRir: [1.2, 1.1, 1, 0.85, 0.65],
  unknownEffort: 1,
  repsPerUnit: 8,
  repFactorMin: 0.5,
  repFactorMax: 1.5,
  timedSetRepFactor: 1,
  fatigueScale: 6,
  lowFatigue: 0.15,
  mildFatigue: 0.4,
  highFatigue: 0.65,
  volumeDays: 7,
} as const

export const RECOVERY_SPEED_MULTIPLIER = { faster: 1.25, typical: 1, slower: 0.8 } as const

export const MUSCLE_HALF_LIFE_HOURS: Record<MuscleId, number> = {
  forearm_flexors: 18,
  forearm_extensors: 18,
  biceps: 20,
  brachialis: 20,
  triceps: 22,
  deltoid_anterior: 22,
  deltoid_lateral: 22,
  deltoid_posterior: 22,
  rectus_abdominis: 18,
  obliques: 18,
  serratus_anterior: 22,
  pectoralis_upper: 26,
  pectoralis_lower: 26,
  trapezius_upper: 26,
  trapezius_middle: 26,
  trapezius_lower: 26,
  rhomboids: 26,
  latissimus_dorsi: 28,
  erector_spinae: 36,
  gluteus_maximus: 30,
  gluteus_medius: 30,
  hip_flexors: 24,
  adductors: 30,
  quadriceps: 32,
  hamstrings: 36,
  gastrocnemius: 22,
  soleus: 22,
  tibialis_anterior: 22,
}

export const MUSCLE_STRENGTH = {
  minReps: 1,
  maxReps: 10,
  currentWindowDays: 42,
  currentSessions: 5,
  baselineSessions: 3,
  provisionalReliability: 0.5,
  fullHistorySessions: 6,
} as const

export const MUSCLE_MORPH = { baseline: 0.35, slope: 0.35, smoothing: 0.15 } as const

export const RECOVERY_COLOUR_STOPS: [number, string][] = [
  [0, '#080808'],
  [0.25, '#512000'],
  [0.5, '#a63d00'],
  [0.75, '#e85c00'],
  [1, '#ff8500'],
]

export const DEVELOPMENT_COLOUR_STOPS: [number, string][] = [
  [0.9, '#1d1f2b'],
  [1, '#24303a'],
  [1.15, '#2f6b80'],
  [1.3, '#6cc4dc'],
]

export const NO_DATA_COLOUR = '#5d5a56'
export const ANATOMY_COLOUR = '#8c3f34'

export const STRENGTH_ENGINE = {
  modelVersion: 'se-1.0.0',
  historyWindowDays: 42,
  recencyHalfLifeDays: 14,
  rirRange: [0, 4] as [number, number],
  effectiveRepsRange: [2, 12] as [number, number],
} as const

export type StrengthEngineMode = 'off' | 'shadow' | 'assist' | 'full'

export type LoadGridSpec = { min: number; step: number; max: number } | { listKg: number[] }

const KETTLEBELLS_KG = { listKg: [4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 36, 40, 48] }

export const LOAD_GRIDS: Record<string, { kg: LoadGridSpec; lb: LoadGridSpec }> = {
  barbell: { kg: { min: 20, step: 2.5, max: 400 }, lb: { min: 45, step: 5, max: 900 } },
  'ez-bar': { kg: { min: 10, step: 2.5, max: 150 }, lb: { min: 20, step: 5, max: 330 } },
  'trap-bar': { kg: { min: 25, step: 2.5, max: 400 }, lb: { min: 55, step: 5, max: 900 } },
  dumbbell: { kg: { min: 2, step: 2, max: 60 }, lb: { min: 5, step: 5, max: 130 } },
  kettlebell: { kg: KETTLEBELLS_KG, lb: KETTLEBELLS_KG },
  machine: { kg: { min: 5, step: 5, max: 300 }, lb: { min: 10, step: 10, max: 660 } },
  cable: { kg: { min: 2.5, step: 2.5, max: 120 }, lb: { min: 5, step: 5, max: 260 } },
}
