import { describe, expect, it } from 'vitest'
import { computeMuscleStates, fatigueBand, recoverySummary } from './muscleState'
import { MUSCLE_IDS } from './muscleRegistry'
import { MUSCLE_ALGORITHM_VERSION } from './coachingConfig'
import { DAY, HOUR, T0, lifted, sets } from './muscleTestData.testdata'

const input = (sessions = [lifted('a', T0, [['Barbell Squat', sets(4, 100, 5)], ['Mystery Move', sets(3, 20, 10)]])], now = T0 + HOUR) => ({
  sessions, now, bodyweightKg: 80,
})

describe('muscle state', () => {
  it('returns one state per canonical muscle with the algorithm version and calculation time', () => {
    const { muscles } = computeMuscleStates(input())
    expect(muscles.map((m) => m.muscleId)).toEqual([...MUSCLE_IDS])
    expect(muscles[0].algorithmVersion).toBe(MUSCLE_ALGORITHM_VERSION)
    expect(muscles[0].calculatedAt).toBe(new Date(T0 + HOUR).toISOString())
  })

  it('marks untrained muscles as having no data rather than recovered', () => {
    const biceps = computeMuscleStates(input()).muscles.find((m) => m.muscleId === 'biceps')!
    expect(biceps.status).toBe('no-data')
    expect(biceps.fatigueScore).toBeNull()
    expect(biceps.recoveryPercentage).toBeNull()
    expect(biceps.confidence).toBe('none')
  })

  it('fills in the trained muscles with fatigue, recovery, volume and contributors', () => {
    const quads = computeMuscleStates(input()).muscles.find((m) => m.muscleId === 'quadriceps')!
    expect(quads.fatigueScore).toBeGreaterThan(0)
    expect(quads.recoveryPercentage).toBeCloseTo(100 * (1 - quads.fatigueScore!))
    expect(quads.lastTrainedAt).toBe(new Date(T0).toISOString())
    expect(quads.contributingExercises[0].name).toBe('Barbell Squat')
    expect(quads.estimatedRecoveryHours).toBeGreaterThan(0)
    expect(quads.morphInfluence).toBe(0.35)
  })

  it('lists the exercises it could not map', () => {
    expect(computeMuscleStates(input()).unmapped).toEqual(['Mystery Move'])
  })

  it('lowers confidence when no effort was logged and while the baseline is still forming', () => {
    const quads = computeMuscleStates(input()).muscles.find((m) => m.muscleId === 'quadriceps')!
    expect(quads.confidence).toBe('low')
    expect(quads.confidenceNotes.length).toBeGreaterThan(0)
    const rated = Array.from({ length: 6 }, (_, i) => lifted(`s${i}`, T0 - (5 - i) * 7 * DAY, [['Barbell Squat', sets(4, 100 + i * 2.5, 5)]], { rpe: 8 }))
    const sure = computeMuscleStates(input(rated, T0 + HOUR)).muscles.find((m) => m.muscleId === 'quadriceps')!
    expect(sure.confidence).toBe('high')
  })

  it('uses the recovery-speed preference without touching development', () => {
    const base = input()
    const typical = computeMuscleStates(base).muscles.find((m) => m.muscleId === 'quadriceps')!
    const slow = computeMuscleStates({ ...base, prefs: { recoverySpeed: 'slower' } }).muscles.find((m) => m.muscleId === 'quadriceps')!
    expect(slow.estimatedRecoveryHours!).toBeGreaterThan(typical.estimatedRecoveryHours!)
    expect(slow.morphInfluence).toBe(typical.morphInfluence)
  })

  it('does not change the calculations when the anatomy model changes', () => {
    const base = input()
    const male = computeMuscleStates({ ...base, prefs: { model: 'male' } })
    const female = computeMuscleStates({ ...base, prefs: { model: 'female' } })
    expect(female).toEqual(male)
  })

  it('bands fatigue into labelled levels', () => {
    expect(fatigueBand(null)).toBe('no-data')
    expect(fatigueBand(0.1)).toBe('low')
    expect(fatigueBand(0.3)).toBe('mild')
    expect(fatigueBand(0.5)).toBe('moderate')
    expect(fatigueBand(0.8)).toBe('high')
  })

  it('summarises how many muscles sit in each band and which is most fatigued', () => {
    const { muscles } = computeMuscleStates(input())
    const summary = recoverySummary(muscles)
    expect(summary.mostFatigued?.muscleId).toBe('quadriceps')
    expect(summary.counts['no-data']).toBeGreaterThan(0)
    expect(Object.values(summary.counts).reduce((a, b) => a + b, 0)).toBe(MUSCLE_IDS.length)
  })
})
