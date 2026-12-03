import { describe, expect, it } from 'vitest'
import { AUTO_FINISH_GRACE_MS, asksForWeight, autoFinishTarget, graceOver } from './autoFinish'
import type { LoggedExercise } from '../types'

const ex = (id: string, done: boolean[]): LoggedExercise => ({
  plannedExerciseId: id,
  name: id,
  sets: done.map((completed, setIndex) => ({ setIndex, targetReps: '8', completed, skipped: false })),
})

describe('graceOver', () => {
  it('ignores taps for the first seconds after a rest', () => {
    expect(graceOver(1000, 1000 + AUTO_FINISH_GRACE_MS - 1)).toBe(false)
    expect(graceOver(1000, 1000 + AUTO_FINISH_GRACE_MS)).toBe(true)
  })
})

describe('autoFinishTarget', () => {
  const list = [ex('a', [true, false]), ex('b', [false, false])]

  it('finishes the open set that was touched', () => {
    expect(autoFinishTarget(list, { exerciseIdx: 1, setIndex: 1 }, 0)).toEqual({ exerciseIdx: 1, setIndex: 1 })
  })

  it('otherwise the next open set, in the touched exercise or the one in progress', () => {
    expect(autoFinishTarget(list, {}, 0)).toEqual({ exerciseIdx: 0, setIndex: 1 })
    expect(autoFinishTarget(list, { exerciseIdx: 1 }, 0)).toEqual({ exerciseIdx: 1, setIndex: 0 })
    expect(autoFinishTarget(list, { exerciseIdx: 0, setIndex: 0 }, 0)).toEqual({ exerciseIdx: 0, setIndex: 1 })
  })

  it('returns null when everything is done', () => {
    expect(autoFinishTarget([ex('a', [true])], {}, 0)).toBeNull()
  })
})

describe('finishing a set goes straight to its weight', () => {
  const set = { setIndex: 0, targetReps: '5', completed: true, skipped: false, unconfirmed: true }
  it('asks for the weight of a loaded lift that has none yet', () => {
    expect(asksForWeight('Barbell Bench Press', { reps: '5', restSeconds: 120, suggestedWeightKg: 60 }, set)).toBe(true)
    expect(asksForWeight('Dumbbell Row', { reps: '10', restSeconds: 90 }, set)).toBe(true)
  })

  it('leaves a weight the athlete already entered alone', () => {
    expect(asksForWeight('Barbell Bench Press', { reps: '5', restSeconds: 120 }, { ...set, weightKg: 60 })).toBe(false)
  })

  it('does not ask for a weight on bodyweight moves or timed holds', () => {
    expect(asksForWeight('Pull-Up', { reps: '8', restSeconds: 90 }, set)).toBe(false)
    expect(asksForWeight('Plank', { reps: '', restSeconds: 60, durationSeconds: 45 }, set)).toBe(false)
  })

  it('asks on a weighted bodyweight move the plan gives a load for', () => {
    expect(asksForWeight('Pull-Up', { reps: '6', restSeconds: 120, suggestedWeightKg: 10 }, set)).toBe(true)
  })
})
