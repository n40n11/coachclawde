import { describe, expect, it } from 'vitest'
import { enrichSessionLoads, observationsFromLogs, strengthEngineMode, weightPredictions } from './loadEnrichment'
import { profileFromBasics } from './basicOnboarding'
import { DEFAULT_PROFILE } from './profileData'
import type { LoggedSession, LoggedSet, PlannedSession, PlannedSet, UserProfile } from '../types'

const now = new Date('2026-12-02T12:00:00')

const set = (weightKg: number, actualReps: number, targetReps = '8', extra: Partial<LoggedSet> = {}): LoggedSet => ({
  setIndex: 0, targetReps, actualReps, weightKg, completed: true, skipped: false, ...extra,
})

const log = (id: string, date: string, name: string, sets: LoggedSet[], extra: Partial<LoggedSession> = {}): LoggedSession => ({
  id, plannedSessionId: `planned-${id}`, weekPlanId: 'p', date, type: 'weights', title: '', focus: '',
  startedAt: `${date}T10:00:00`, completedAt: `${date}T11:00:00`, status: 'complete',
  loggedExercises: [{ plannedExerciseId: 'e1', name, sets: sets.map((s, i) => ({ ...s, setIndex: i })) }],
  ...extra,
})

const planned = (name: string, sets: PlannedSet[], id = 'session-2026-12-02-upper'): PlannedSession => ({
  id, date: '2026-12-02', dayOfWeek: 'Wed', type: 'weights', title: 'Upper', focus: 'Chest',
  estimatedMinutes: 45, intensity: 'moderate', exercises: [{ id: 'e1', name, sets }],
})

const sets = (n: number, reps = '8', suggestedWeightKg?: number): PlannedSet[] =>
  Array.from({ length: n }, () => ({ reps, rpe: 8, restSeconds: 120, ...(suggestedWeightKg ? { suggestedWeightKg } : {}) }))

const weights = (s: PlannedSession) => s.exercises![0].sets.map((x) => x.suggestedWeightKg)

const athlete = (medical: boolean): UserProfile => ({
  ...DEFAULT_PROFILE,
  ...profileFromBasics({
    name: 'Sam', sex: 'other', age: 30, activity: '1-2x', where: ['gym'],
    injuries: '', medical, cleared: false, notes: '',
  }, now),
}) as UserProfile

describe('strength engine mode', () => {
  it('reads the build flag, defaulting to shadow', () => {
    expect(strengthEngineMode(undefined)).toBe('shadow')
    expect(strengthEngineMode('')).toBe('shadow')
    expect(strengthEngineMode('off')).toBe('off')
    expect(strengthEngineMode('assist')).toBe('assist')
    expect(strengthEngineMode('full')).toBe('full')
    expect(strengthEngineMode('nonsense')).toBe('shadow')
  })

  it('shows Claude’s weights in shadow mode while still predicting its own', () => {
    const history = [log('a', '2026-11-30', 'Barbell Bench Press', [set(60, 8), set(60, 8)])]
    const p = planned('Barbell Bench Press', sets(2, '8', 70))
    const out = enrichSessionLoads(p, { logs: history, now, mode: 'shadow' })
    expect(out.session).toBe(p)
    expect(out.results[0].map((r) => r?.recommendedLoadKg)).toEqual([60, 60])
  })
})

describe('observations from logs', () => {
  it('keeps only completed sets with a weight and reps (AT-11)', () => {
    const l = log('a', '2026-11-30', 'Barbell Bench Press', [
      set(60, 8),
      set(100, 8, '8', { completed: false }),
      set(70, 8, '8', { skipped: true }),
      { setIndex: 3, targetReps: '8', weightKg: 80, completed: true, skipped: false },
    ])
    const out = observationsFromLogs([l], 'me')
    expect(out.map((o) => o.actualLoadKg)).toEqual([60])
    expect(out[0]).toMatchObject({ userId: 'me', sessionId: 'a', setType: 'working', completed: true, failureFlag: false, setIndex: 0 })
    expect(out[0].actualRir).toBeUndefined()
  })

  it('flags missed reps as a failure and session pain notes as a pain flag', () => {
    const l = log('a', '2026-11-30', 'Barbell Bench Press', [set(60, 6, '8-10')], { painNotes: 'shoulder twinge' })
    expect(observationsFromLogs([l], 'me')[0]).toMatchObject({ failureFlag: true, painOrTechniqueFlag: true })
  })

  it('ignores skipped sessions and timed sets', () => {
    const skipped = log('a', '2026-11-30', 'Barbell Bench Press', [set(60, 8)], { status: 'skipped' })
    const timed = log('b', '2026-11-30', 'Plank', [{ setIndex: 0, targetReps: '', actualSeconds: 60, completed: true, skipped: false }])
    expect(observationsFromLogs([skipped, timed], 'me')).toEqual([])
  })
})

describe('enrichSessionLoads', () => {
  const history = [log('a', '2026-11-30', 'Barbell Bench Press', [set(60, 8), set(60, 8)])]

  it('replaces the plan’s weight with the engine’s when the history supports one', () => {
    const out = enrichSessionLoads(planned('Barbell Bench Press', sets(3, '8', 70)), { logs: history, now, mode: 'assist' })
    expect(weights(out.session)).toEqual([60, 60, 60])
    expect(out.results[0][0]?.method).toBe('direct_history')
  })

  it('keeps the plan’s weight in assist mode when the engine has no estimate', () => {
    const out = enrichSessionLoads(planned('Barbell Bench Press', sets(2, '10', 70)), { logs: history, now, mode: 'assist' })
    expect(weights(out.session)).toEqual([70, 70])
    expect(out.results[0][0]?.requiresCalibration).toBe(true)
  })

  it('shows no invented weight in full mode when the engine has no estimate (FR-04)', () => {
    const out = enrichSessionLoads(planned('Barbell Bench Press', sets(2, '10', 70)), { logs: history, now, mode: 'full' })
    expect(weights(out.session)).toEqual([undefined, undefined])
  })

  it('leaves the plan as it was when the engine is off (rollback)', () => {
    const p = planned('Barbell Bench Press', sets(2, '8', 70))
    expect(enrichSessionLoads(p, { logs: history, now, mode: 'off' }).session).toBe(p)
  })

  it('drops the plan’s weight after pain was noted on the lift', () => {
    const sore = [log('a', '2026-11-30', 'Barbell Bench Press', [set(60, 8)], { painNotes: 'elbow' })]
    const out = enrichSessionLoads(planned('Barbell Bench Press', sets(1, '8', 70)), { logs: sore, now, mode: 'assist' })
    expect(weights(out.session)).toEqual([undefined])
    expect(out.results[0][0]?.reasonCodes).toContain('pain_or_technique_review')
  })

  it('shows no weight rather than rounding up when reps were missed at the bar (AT-08)', () => {
    const light = [log('a', '2026-11-30', 'Barbell Bench Press', [set(20, 5)])]
    const out = enrichSessionLoads(planned('Barbell Bench Press', sets(1, '8', 20)), { logs: light, now, mode: 'assist' })
    expect(weights(out.session)).toEqual([undefined])
  })

  it('keeps dumbbell weights per hand (AT-03)', () => {
    const db = [log('a', '2026-11-30', 'Dumbbell Bench Press', [set(20, 10, '10')])]
    const out = enrichSessionLoads(planned('Dumbbell Bench Press', sets(1, '10')), { logs: db, now, mode: 'assist' })
    expect(weights(out.session)).toEqual([20])
  })

  it('updates later sets from sets completed this session and leaves the log untouched (AT-17)', () => {
    const current = log('now', '2026-12-02', 'Barbell Bench Press', [set(62.5, 8), set(0, 0, '8', { completed: false })], { status: 'in-progress', completedAt: undefined })
    const before = structuredClone(current)
    const out = enrichSessionLoads(planned('Barbell Bench Press', sets(2, '8')), { logs: [...history, current], currentLog: current, now, mode: 'assist' })
    expect(weights(out.session)).toEqual([60, 62.5])
    expect(current).toEqual(before)
  })

  it('offers a lighter weight after missed reps earlier in the session', () => {
    const current = log('now', '2026-12-02', 'Barbell Bench Press', [set(60, 6), set(0, 0, '8', { completed: false })], { status: 'in-progress', completedAt: undefined })
    const out = enrichSessionLoads(planned('Barbell Bench Press', sets(2, '8')), { logs: [...history, current], currentLog: current, now, mode: 'assist' })
    expect(weights(out.session)[1]).toBe(57.5)
  })

  it('leaves proven-program sessions, timed sets and unsupported exercises to their existing weights (AT-13, AT-18)', () => {
    const program = planned('Barbell Bench Press', sets(1, '8', 70), 'tpl-gzclp-a1-0')
    expect(enrichSessionLoads(program, { logs: history, now, mode: 'assist' }).session).toBe(program)
    const timed = planned('Plank', [{ reps: '', restSeconds: 60, durationSeconds: 45 }])
    expect(enrichSessionLoads(timed, { logs: history, now, mode: 'assist' }).session.exercises![0].sets[0]).toEqual({ reps: '', restSeconds: 60, durationSeconds: 45 })
    const bw = planned('Weighted Dip', sets(1, '8', 10))
    expect(weights(enrichSessionLoads(bw, { logs: history, now, mode: 'assist' }).session)).toEqual([10])
  })

  it('reads older plans without exercises or targets (AT-18)', () => {
    const cardio: PlannedSession = { ...planned('x', []), type: 'cardio', exercises: undefined, intervals: [{ label: 'Run', repeats: 1, restSeconds: 0 }] }
    expect(enrichSessionLoads(cardio, { logs: history, now, mode: 'assist' }).session).toEqual(cardio)
    const amrap = planned('Barbell Bench Press', [{ reps: 'AMRAP', restSeconds: 90, suggestedWeightKg: 50 }])
    expect(weights(enrichSessionLoads(amrap, { logs: history, now, mode: 'assist' }).session)).toEqual([50])
  })

  it('keeps the workout usable when the logs are malformed (AT-14)', () => {
    const broken = [{ ...history[0], loggedExercises: [{ plannedExerciseId: 'e1', name: 'Barbell Bench Press', sets: null }] }] as unknown as LoggedSession[]
    const p = planned('Barbell Bench Press', sets(1, '8', 70))
    expect(enrichSessionLoads(p, { logs: broken, now, mode: 'assist' }).session).toBe(p)
  })

  it('blocks escalation while a medical flag is uncleared (FR-11)', () => {
    const out = enrichSessionLoads(planned('Barbell Bench Press', sets(1, '8')), { logs: history, now, mode: 'assist', profile: athlete(true) })
    expect(out.results[0][0]?.reasonCodes).toContain('escalation_blocked')
    const free = enrichSessionLoads(planned('Barbell Bench Press', sets(1, '8')), { logs: history, now, mode: 'assist', profile: athlete(false) })
    expect(free.results[0][0]?.reasonCodes).not.toContain('escalation_blocked')
  })
})

describe('weight predictions saved with each set', () => {
  const history = [log('a', '2026-11-30', 'Barbell Bench Press', [set(60, 8), set(60, 8)])]

  it('records Claude’s weight and the engine’s prediction side by side', () => {
    const stored = planned('Barbell Bench Press', sets(3, '8', 70))
    const enriched = enrichSessionLoads(stored, { logs: history, now })
    expect(weightPredictions(stored, enriched, 'e1', 1)).toEqual({ plannedWeightKg: 70, engineWeightKg: 60 })
  })

  it('records only Claude’s weight when the engine has no prediction', () => {
    const stored = planned('Barbell Bench Press', sets(1, '8', 70))
    const enriched = enrichSessionLoads(stored, { logs: [], now })
    expect(weightPredictions(stored, enriched, 'e1', 0)).toEqual({ plannedWeightKg: 70 })
  })

  it('records only the engine’s prediction when Claude gave no weight', () => {
    const stored = planned('Barbell Bench Press', sets(1, '8'))
    const enriched = enrichSessionLoads(stored, { logs: history, now })
    expect(weightPredictions(stored, enriched, 'e1', 0)).toEqual({ engineWeightKg: 60 })
  })

  it('records Claude’s weight with the engine switched off', () => {
    const stored = planned('Barbell Bench Press', sets(1, '8', 70))
    const enriched = enrichSessionLoads(stored, { logs: history, now, mode: 'off' })
    expect(weightPredictions(stored, enriched, 'e1', 0)).toEqual({ plannedWeightKg: 70 })
  })

  it('records nothing for timed holds or an exercise the plan doesn’t have', () => {
    const stored = planned('Plank', [{ reps: '', restSeconds: 60, durationSeconds: 45 }])
    const enriched = enrichSessionLoads(stored, { logs: history, now })
    expect(weightPredictions(stored, enriched, 'e1', 0)).toEqual({})
    expect(weightPredictions(stored, enriched, 'missing', 0)).toEqual({})
  })
})
