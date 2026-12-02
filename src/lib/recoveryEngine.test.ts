import { describe, expect, it } from 'vitest'
import {
  effortFactor,
  fatigueFromResidual,
  hoursToLowFatigue,
  muscleRecovery,
  repetitionFactor,
  sessionTime,
} from './recoveryEngine'
import { DAY, HOUR, T0, lifted, sets } from './muscleTestData.testdata'

describe('recovery engine', () => {
  it('weights effort by reps in reserve from the session RPE, neutral when unknown', () => {
    expect(effortFactor(0)).toBe(1.2)
    expect(effortFactor(2)).toBe(1)
    expect(effortFactor(3)).toBe(0.85)
    expect(effortFactor(6)).toBe(0.65)
    expect(effortFactor(undefined)).toBe(1)
  })

  it('scales a set by the square root of reps over eight, clamped', () => {
    expect(repetitionFactor(8)).toBe(1)
    expect(repetitionFactor(2)).toBe(0.5)
    expect(repetitionFactor(30)).toBe(1.5)
    expect(repetitionFactor(null)).toBe(1)
  })

  it('bounds fatigue between 0 and 1 from the summed residual stimulus', () => {
    expect(fatigueFromResidual(0)).toBe(0)
    expect(fatigueFromResidual(6)).toBeCloseTo(1 - Math.exp(-1))
    expect(fatigueFromResidual(1000)).toBeLessThanOrEqual(1)
  })

  it('needs no time to reach low fatigue when already below it, and one half-life per halving above it', () => {
    expect(hoursToLowFatigue(0.1, 30)).toBe(0)
    const low = -6 * Math.log(0.85)
    expect(hoursToLowFatigue(low * 4, 30)).toBeCloseTo(60)
  })

  it('halves one set of eight reps after one half-life of the trained muscle', () => {
    const s = lifted('a', T0, [['Leg Extension', [[40, 8]]]])
    const r = muscleRecovery([s], T0 + 32 * HOUR, 'typical')
    expect(r.quadriceps.residualStimulus).toBeCloseTo(0.5)
    expect(r.quadriceps.fatigue).toBeCloseTo(1 - Math.exp(-0.5 / 6))
    expect(r.quadriceps.recovery).toBeCloseTo(100 * Math.exp(-0.5 / 6))
  })

  it('raises fatigue after a completed workout and leaves unrelated muscles without data', () => {
    const before = muscleRecovery([], T0 + HOUR, 'typical')
    const after = muscleRecovery([lifted('a', T0, [['Barbell Squat', sets(4, 100, 5)]])], T0 + HOUR, 'typical')
    expect(before.quadriceps.hasData).toBe(false)
    expect(after.quadriceps.fatigue).toBeGreaterThan(0.2)
    expect(after.biceps.hasData).toBe(false)
    expect(after.biceps.fatigue).toBe(0)
  })

  it('lowers fatigue steadily as time passes without training', () => {
    const s = [lifted('a', T0, [['Barbell Squat', sets(5, 100, 5)]])]
    const values = [1, 6, 12, 24, 48, 96].map((h) => muscleRecovery(s, T0 + h * HOUR, 'typical').quadriceps.fatigue)
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeLessThan(values[i - 1])
  })

  it('adds up overlapping sessions before bounding them', () => {
    const one = muscleRecovery([lifted('a', T0, [['Barbell Squat', sets(4, 100, 5)]])], T0 + DAY, 'typical')
    const two = muscleRecovery([
      lifted('a', T0, [['Barbell Squat', sets(4, 100, 5)]]),
      lifted('b', T0 + 12 * HOUR, [['Leg Press', sets(3, 150, 10)]]),
    ], T0 + DAY, 'typical')
    expect(two.quadriceps.residualStimulus).toBeGreaterThan(one.quadriceps.residualStimulus)
    expect(two.quadriceps.fatigue).toBeGreaterThan(one.quadriceps.fatigue)
  })

  it('takes longer to reach low fatigue with a slower recovery setting', () => {
    const s = [lifted('a', T0, [['Barbell Squat', sets(6, 100, 5)]])]
    const at = T0 + 2 * HOUR
    const fast = muscleRecovery(s, at, 'faster').quadriceps.hoursToLowFatigue!
    const typical = muscleRecovery(s, at, 'typical').quadriceps.hoursToLowFatigue!
    const slow = muscleRecovery(s, at, 'slower').quadriceps.hoursToLowFatigue!
    expect(fast).toBeLessThan(typical)
    expect(typical).toBeLessThan(slow)
  })

  it('predicts the time at which fatigue falls to the low threshold', () => {
    const s = [lifted('a', T0, [['Barbell Squat', sets(6, 100, 5)]])]
    const hours = muscleRecovery(s, T0 + HOUR, 'typical').quadriceps.hoursToLowFatigue!
    expect(hours).toBeGreaterThan(0)
    expect(muscleRecovery(s, T0 + HOUR + hours * HOUR, 'typical').quadriceps.fatigue).toBeCloseTo(0.15, 5)
  })

  it('stops counting a deleted workout', () => {
    const a = lifted('a', T0, [['Barbell Bench Press', sets(4, 80, 6)]])
    const b = lifted('b', T0 + DAY, [['Barbell Squat', sets(4, 100, 5)]])
    const now = T0 + 2 * DAY
    expect(muscleRecovery([a, b], now, 'typical').pectoralis_lower.fatigue).toBeGreaterThan(0)
    const without = muscleRecovery([b], now, 'typical')
    expect(without.pectoralis_lower.fatigue).toBe(0)
    expect(without.pectoralis_lower.hasData).toBe(false)
  })

  it('ignores planned, in-progress and skipped work', () => {
    const now = T0 + HOUR
    const skippedSession = lifted('a', T0, [['Barbell Squat', sets(4, 100, 5)]], { status: 'skipped' })
    const inProgress = lifted('b', T0, [['Barbell Squat', sets(4, 100, 5)]], { status: 'in-progress', completedAt: undefined })
    const skippedSets = lifted('c', T0, [['Barbell Squat', [{ skipped: true }, { skipped: true }]]])
    const r = muscleRecovery([skippedSession, inProgress, skippedSets], now, 'typical')
    expect(r.quadriceps.residualStimulus).toBe(0)
  })

  it('counts harder sessions for more when an RPE was logged and marks effort as known', () => {
    const easy = muscleRecovery([lifted('a', T0, [['Leg Extension', sets(3, 40, 8)]], { rpe: 6 })], T0 + HOUR, 'typical')
    const hard = muscleRecovery([lifted('a', T0, [['Leg Extension', sets(3, 40, 8)]], { rpe: 10 })], T0 + HOUR, 'typical')
    const unknown = muscleRecovery([lifted('a', T0, [['Leg Extension', sets(3, 40, 8)]])], T0 + HOUR, 'typical')
    expect(hard.quadriceps.fatigue).toBeGreaterThan(easy.quadriceps.fatigue)
    expect(hard.quadriceps.effortKnownShare).toBe(1)
    expect(unknown.quadriceps.effortKnownShare).toBe(0)
  })

  it('reports when the muscle was last trained, its recent volume and the exercises behind it', () => {
    const s = [
      lifted('a', T0 - 10 * DAY, [['Leg Press', sets(3, 150, 10)]]),
      lifted('b', T0, [['Barbell Squat', sets(4, 100, 8)], ['Leg Extension', sets(2, 40, 8)]]),
    ]
    const q = muscleRecovery(s, T0 + HOUR, 'typical').quadriceps
    expect(q.lastTrainedAt).toBe(new Date(T0).toISOString())
    expect(q.recentVolume).toBeCloseTo(6)
    expect(q.contributors.map((c) => c.name)).toEqual(['Barbell Squat', 'Leg Press', 'Leg Extension'])
  })

  it('counts a muscle trained before the window as recovered rather than unknown', () => {
    const s = [lifted('a', T0 - 40 * DAY, [['Barbell Squat', sets(4, 100, 5)]])]
    const q = muscleRecovery(s, T0, 'typical').quadriceps
    expect(q.hasData).toBe(true)
    expect(q.fatigue).toBe(0)
    expect(q.hoursToLowFatigue).toBe(0)
  })

  it('times a session by when it finished, falling back to its start and then its date', () => {
    const s = lifted('a', T0, [])
    expect(sessionTime(s)).toBe(T0)
    expect(sessionTime({ ...s, completedAt: undefined })).toBe(T0 - HOUR)
    expect(Number.isFinite(sessionTime({ ...s, completedAt: undefined, startedAt: '' }))).toBe(true)
  })

  it('never returns invalid numbers for odd or missing data', () => {
    const odd = lifted('a', T0, [
      ['Barbell Squat', [[undefined, 0], [Number.NaN, 5]]],
      ['Plank', [{ seconds: 60 }]],
      ['Mystery Move', sets(3, 20, 10)],
    ])
    const r = muscleRecovery([odd, lifted('b', T0 + 5 * DAY, [])], T0 + HOUR, 'typical')
    for (const m of Object.values(r)) {
      expect(Number.isFinite(m.fatigue)).toBe(true)
      expect(Number.isFinite(m.recovery)).toBe(true)
      expect(Number.isFinite(m.residualStimulus)).toBe(true)
      if (m.hoursToLowFatigue != null) expect(Number.isFinite(m.hoursToLowFatigue)).toBe(true)
    }
  })
})
