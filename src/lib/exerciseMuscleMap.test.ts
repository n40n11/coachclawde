import { describe, expect, it } from 'vitest'
import { EXERCISE_MUSCLES, musclesForExercise, unmappedExercises } from './exerciseMuscleMap'
import { PROGRAM_LIBRARY } from './programLibrary'
import { MUSCLE_IDS } from './muscleRegistry'

describe('exercise-to-muscle map', () => {
  it('maps every exercise in the proven programs', () => {
    const names = PROGRAM_LIBRARY.flatMap((p) => p.workouts.flatMap((w) => w.exercises.map((e) => e.name)))
    expect(unmappedExercises(names)).toEqual([])
  })

  it('matches spelling, plural and hyphen variants of a name', () => {
    expect(musclesForExercise('Triceps Pushdown')?.key).toBe('triceps-pushdown')
    expect(musclesForExercise('tricep push-downs')?.key).toBe('triceps-pushdown')
    expect(musclesForExercise('Pull Ups')?.key).toBe('pull-up')
    expect(musclesForExercise('DB Bench Press')?.key).toBe('bench-press')
  })

  it('matches an unlisted equipment variant when only one exercise fits', () => {
    expect(musclesForExercise('Kettlebell Hip Thrust')?.key).toBe('hip-thrust')
  })

  it('leaves unknown exercises unmapped instead of guessing', () => {
    expect(musclesForExercise('Turkish Get-Up')).toBeUndefined()
    expect(unmappedExercises(['Turkish Get-Up', 'turkish get up', 'Barbell Squat'])).toEqual(['Turkish Get-Up'])
  })

  it('only uses canonical muscles with contributions between 0 and 1', () => {
    const keys = new Set<string>()
    for (const e of EXERCISE_MUSCLES) {
      expect(keys.has(e.key)).toBe(false)
      keys.add(e.key)
      for (const [id, w] of Object.entries(e.muscles)) {
        expect(MUSCLE_IDS).toContain(id)
        expect(w).toBeGreaterThan(0)
        expect(w).toBeLessThanOrEqual(1)
      }
    }
  })
})
