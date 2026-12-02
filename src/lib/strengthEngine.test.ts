import { describe, expect, it } from 'vitest'
import { exerciseMetadata, type ExerciseMetadata } from './exerciseLoad'
import { candidateLoadKg, recommendLoad, strengthFromSet, type EngineContext, type Estimator, type LoadRequest, type SetObservation } from './strengthEngine'

const now = new Date('2026-12-02T12:00:00Z')
const bench = exerciseMetadata('Barbell Bench Press')

const obs = (p: Partial<SetObservation> = {}): SetObservation => ({
  id: 's1', userId: 'u1', exerciseId: bench.exerciseId, sessionId: 'a', performedAt: '2026-11-30T10:00:00Z',
  actualLoadKg: 60, actualReps: 8, actualRir: 2, setType: 'working', completed: true, ...p,
})
const ctx = (observations: SetObservation[], extra: Partial<EngineContext> = {}): EngineContext => ({
  userId: 'u1', now, observations, metadata: bench, ...extra,
})
const req = (p: Partial<LoadRequest> = {}): LoadRequest => ({ exerciseId: bench.exerciseId, targetReps: 10, targetRir: 2, setIndex: 0, ...p })

const transfer = (validated: boolean, enabled: boolean, kg = 100): Estimator => ({
  method: 'exercise_transfer', validated, enabled,
  estimate: (r, _c, meta) => ({
    exerciseId: r.exerciseId, recommendedLoadKg: kg, estimated1RmKg: null, workingLoadIntervalKg: null, intervalStatus: 'unavailable',
    loadSemantics: meta.loadSemantics, method: 'exercise_transfer', confidence: 'low', reasonCodes: [], evidenceSetIds: [],
    requiresCalibration: false, modelVersion: 'transfer-test',
  }),
})

describe('same-exercise estimator', () => {
  it('turns 60 kg × 8 at RIR 2 into an 80 kg strength proxy and a 57.14 kg candidate for 10 reps at RIR 2 (AT-01)', () => {
    const s = strengthFromSet(60, 8, 2)
    expect(s).toBeCloseTo(80, 9)
    expect(candidateLoadKg(s, 10, 2)).toBeCloseTo(57.142857, 6)
  })

  it('rounds the 57.14 kg candidate down to 55 kg on a 2.5 kg barbell grid (AT-01)', () => {
    const r = recommendLoad(req(), ctx([obs()]))
    expect(r.method).toBe('direct_history')
    expect(r.estimated1RmKg).toBeCloseTo(80, 9)
    expect(r.recommendedLoadKg).toBe(55)
    expect(r.evidenceSetIds).toEqual(['s1'])
    expect(r.requiresCalibration).toBe(false)
  })

  it('derives no e1RM without actual RIR and uses the comparable load as a reference (AT-04)', () => {
    const r = recommendLoad(req({ targetReps: 8 }), ctx([obs({ actualRir: undefined })]))
    expect(r.estimated1RmKg).toBeNull()
    expect(r.recommendedLoadKg).toBe(60)
    expect(r.reasonCodes).toContain('comparable_reference')
  })

  it('asks for calibration when RIR is unknown and the target has more reps than any recent set (AT-04)', () => {
    const r = recommendLoad(req({ targetReps: 10 }), ctx([obs({ actualRir: undefined })]))
    expect(r.recommendedLoadKg).toBeNull()
    expect(r.method).toBe('manual_calibration')
    expect(r.requiresCalibration).toBe(true)
  })

  it('does not extrapolate Epley past 12 effective reps (AT-05)', () => {
    const r = recommendLoad(req({ targetReps: 10 }), ctx([obs({ actualReps: 11, actualRir: 2 })]))
    expect(r.estimated1RmKg).toBeNull()
    expect(r.reasonCodes).toContain('comparable_reference')
    expect(r.recommendedLoadKg).toBe(60)
  })

  it('treats a target beyond 12 effective reps as unsupported for Epley', () => {
    const r = recommendLoad(req({ targetReps: 12, targetRir: 2 }), ctx([obs()]))
    expect(r.estimated1RmKg).toBeNull()
  })

  it('excludes evidence logged on a different machine (AT-06)', () => {
    const lat = exerciseMetadata('Lat Pulldown')
    const r = recommendLoad(
      req({ exerciseId: lat.exerciseId, equipmentKey: 'stack-b' }),
      ctx([obs({ exerciseId: lat.exerciseId, equipmentKey: 'stack-a' })], { metadata: lat }),
    )
    expect(r.recommendedLoadKg).toBeNull()
    expect(r.reasonCodes).toContain('no_history')
  })

  it('returns a null load and asks for calibration with no observations (AT-07)', () => {
    const r = recommendLoad(req(), ctx([]))
    expect(r).toMatchObject({ recommendedLoadKg: null, method: 'manual_calibration', requiresCalibration: true })
    expect(r.reasonCodes).toContain('no_history')
  })

  it('never rounds up to the smallest available load (AT-08)', () => {
    const meta: ExerciseMetadata = { ...bench, availableLoadsKg: [10, 15, 20] }
    const r = recommendLoad(req(), ctx([obs({ actualLoadKg: 8.4 })], { metadata: meta }))
    expect(r.estimated1RmKg).toBeCloseTo(11.2, 9)
    expect(r.recommendedLoadKg).toBeNull()
    expect(r.reasonCodes).toContain('below_minimum_load')
  })

  it('prefers direct history over an approved transfer (AT-09)', () => {
    const r = recommendLoad(req(), ctx([obs()], { estimators: [transfer(true, true)] }))
    expect(r.method).toBe('direct_history')
    expect(r.recommendedLoadKg).toBe(55)
  })

  it('blocks the load and asks for review after a pain flag (AT-10)', () => {
    const r = recommendLoad(req({ targetReps: 8 }), ctx([obs({ painOrTechniqueFlag: true })]))
    expect(r.recommendedLoadKg).toBeNull()
    expect(r.reasonCodes).toContain('pain_or_technique_review')
  })

  it('never goes above the recent load under a restriction (AT-10)', () => {
    const r = recommendLoad(req({ targetReps: 5, targetRir: 2 }), ctx([obs({ actualRir: 4 })], { restricted: true }))
    expect(r.recommendedLoadKg).toBeLessThanOrEqual(60)
    expect(r.reasonCodes).toContain('escalation_blocked')
  })

  it('caps an Epley increase at the recent comparable load', () => {
    const r = recommendLoad(req({ targetReps: 8, targetRir: 0 }), ctx([obs({ actualRir: 4 })]))
    expect(r.recommendedLoadKg).toBe(60)
    expect(r.reasonCodes).toContain('capped_at_recent_load')
  })

  it('treats a load the athlete has lifted as available even off the default grid', () => {
    const db = exerciseMetadata('Dumbbell Bench Press')
    const r = recommendLoad(
      req({ exerciseId: db.exerciseId, targetReps: 10 }),
      ctx([obs({ exerciseId: db.exerciseId, actualLoadKg: 25, actualReps: 10, actualRir: undefined })], { metadata: db }),
    )
    expect(r.recommendedLoadKg).toBe(25)
  })

  it('offers a lower available load after missed reps', () => {
    const r = recommendLoad(req({ targetReps: 8 }), ctx([obs({ actualReps: 6, actualRir: undefined, failureFlag: true })]))
    expect(r.recommendedLoadKg).toBe(57.5)
    expect(r.reasonCodes).toContain('missed_reps_lower_load')
  })

  it('excludes another user’s, future-dated and invalid observations (AT-12)', () => {
    const r = recommendLoad(req(), ctx([
      obs({ id: 'other', userId: 'u2' }),
      obs({ id: 'future', performedAt: '2026-12-09T10:00:00Z' }),
      obs({ id: 'nan', actualLoadKg: Number.NaN }),
      obs({ id: 'zero', actualReps: 0 }),
      obs({ id: 'frac', actualReps: 7.5 }),
      obs({ id: 'bad-date', performedAt: 'yesterday' }),
      obs({ id: 'warm', setType: 'warmup' }),
      obs({ id: 'open', completed: false }),
    ]))
    expect(r.recommendedLoadKg).toBeNull()
    expect(r.evidenceSetIds).toEqual([])
  })

  it('ignores sets older than the 42-day window', () => {
    const r = recommendLoad(req(), ctx([obs({ performedAt: '2026-10-15T10:00:00Z' })]))
    expect(r.recommendedLoadKg).toBeNull()
  })

  it('weights recent sessions more than old ones', () => {
    const r = recommendLoad(req({ targetReps: 8, targetRir: 2 }), ctx([
      obs({ id: 'old', sessionId: 'o', performedAt: '2026-11-02T10:00:00Z', actualLoadKg: 90 }),
      obs({ id: 'a', sessionId: 'a', performedAt: '2026-11-30T10:00:00Z', actualLoadKg: 60 }),
      obs({ id: 'b', sessionId: 'b', performedAt: '2026-12-01T10:00:00Z', actualLoadKg: 60 }),
    ]))
    expect(r.estimated1RmKg).toBeCloseTo(80, 9)
    expect(r.confidence).toBe('high')
    expect(r.intervalStatus).toBe('provisional')
  })

  it('gives existing behaviour to assisted, bodyweight and timed exercises (AT-13)', () => {
    for (const name of ['Assisted Pull-Up', 'Push-Up', 'Plank', 'Weighted Dip']) {
      const meta = exerciseMetadata(name)
      const r = recommendLoad(req({ exerciseId: meta.exerciseId }), ctx([obs({ exerciseId: meta.exerciseId })], { metadata: meta }))
      expect(r.method).toBe('unsupported')
      expect(r.recommendedLoadKg).toBeNull()
    }
  })

  it('returns a manual result when the estimator throws (AT-14)', () => {
    const r = recommendLoad(req(), ctx(null as unknown as SetObservation[]))
    expect(r.method).toBe('manual_calibration')
    expect(r.reasonCodes).toContain('estimator_error')
  })

  it('returns a manual result for a non-finite estimate (AT-14)', () => {
    const r = recommendLoad(req(), ctx([obs({ actualLoadKg: 1.5e308 })]))
    expect(r.recommendedLoadKg).toBeNull()
    expect(r.reasonCodes).toContain('estimator_non_finite')
  })

  it('gives identical output for the same input, reference time and version, whatever the order (AT-15)', () => {
    const list = [obs({ id: 'a', sessionId: 'a' }), obs({ id: 'b', sessionId: 'b', performedAt: '2026-11-20T10:00:00Z', actualLoadKg: 55 })]
    const a = recommendLoad(req(), ctx(list))
    expect(recommendLoad(req(), ctx(list))).toEqual(a)
    expect(recommendLoad(req(), ctx([...list].reverse()))).toEqual(a)
    expect(a.modelVersion).toBe('se-1.0.0')
  })

  it('shows no numerical transfer while the transfer is unvalidated or disabled (AT-16)', () => {
    for (const t of [transfer(false, true), transfer(true, false)]) {
      const r = recommendLoad(req(), ctx([], { estimators: [t] }))
      expect(r.recommendedLoadKg).toBeNull()
      expect(r.method).toBe('manual_calibration')
      expect(r.shadow?.[0].recommendedLoadKg).toBe(100)
    }
  })

  it('uses a validated, enabled transfer only when there is no direct history', () => {
    const r = recommendLoad(req(), ctx([], { estimators: [transfer(true, true, 52)] }))
    expect(r.method).toBe('exercise_transfer')
    expect(r.recommendedLoadKg).toBe(50)
  })

  it('returns a manual result when direct history is switched off', () => {
    const r = recommendLoad(req(), ctx([obs()], { directHistory: false }))
    expect(r.recommendedLoadKg).toBeNull()
    expect(r.reasonCodes).toContain('direct_history_disabled')
  })
})
