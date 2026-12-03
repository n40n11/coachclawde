import { describe, expect, it } from 'vitest'
import { exerciseFeel, feelPhrase, FEEL_LABELS, FEEL_RATINGS, readFeel, sessionFeels, withExerciseFeel } from './exerciseFeel'
import type { LoggedExercise, LoggedSession } from '../types'

const squat: LoggedExercise = { plannedExerciseId: 'ex-squat', name: 'Back Squat', sets: [{ setIndex: 0, targetReps: '5', actualReps: 5, weightKg: 100, completed: true, skipped: false }] }
const row: LoggedExercise = { plannedExerciseId: 'ex-row', name: 'Barbell Row', sets: [] }

function session(overrides: Partial<LoggedSession> = {}): LoggedSession {
  return {
    id: 'log-1', plannedSessionId: 's-1', weekPlanId: 'p-1', date: '2026-12-01', type: 'weights',
    title: 'Lower', focus: 'Legs', startedAt: '2026-12-01T09:00:00Z', status: 'complete',
    loggedExercises: [squat, row], ...overrides,
  }
}

describe('exercise feel', () => {
  it('keeps two exercises with different ratings apart after a save and reopen', () => {
    let exercises = withExerciseFeel([squat, row], 'ex-squat', 5)
    exercises = withExerciseFeel(exercises, 'ex-row', 2)
    const reopened: LoggedSession = JSON.parse(JSON.stringify(session({ loggedExercises: exercises })))
    expect(reopened.loggedExercises?.map(exerciseFeel)).toEqual([5, 2])
  })

  it('changes only the rated exercise and leaves its sets alone', () => {
    const exercises = withExerciseFeel([squat, row], 'ex-row', 4)
    expect(exercises[0]).toBe(squat)
    expect(exercises[1]).toEqual({ ...row, feel: 4 })
  })

  it('clears a rating by removing it', () => {
    const rated = withExerciseFeel([squat], 'ex-squat', 3)
    expect(withExerciseFeel(rated, 'ex-squat', undefined)[0]).not.toHaveProperty('feel')
  })

  it('leaves the list untouched when the exercise has no log yet', () => {
    const exercises = [squat]
    expect(withExerciseFeel(exercises, 'ex-missing', 4)).toBe(exercises)
  })

  it('never copies an old session-wide rating onto its exercises', () => {
    const feels = sessionFeels(session({ feelings: 4 }))
    expect(feels.session).toBe(4)
    expect(feels.exercises).toEqual([
      { plannedExerciseId: 'ex-squat', name: 'Back Squat' },
      { plannedExerciseId: 'ex-row', name: 'Barbell Row' },
    ])
  })

  it('reads an old unrated session as having no ratings at all', () => {
    const feels = sessionFeels(session({ loggedExercises: undefined }))
    expect(feels).toEqual({ exercises: [] })
  })

  it('ignores stored ratings outside one to five', () => {
    expect(readFeel(0)).toBeUndefined()
    expect(readFeel(6)).toBeUndefined()
    expect(readFeel(2.5)).toBeUndefined()
    expect(readFeel('4')).toBeUndefined()
    expect(readFeel(4)).toBe(4)
  })

  it('gives every face its own readable label and spoken phrase', () => {
    const labels = FEEL_RATINGS.map((r) => FEEL_LABELS[r])
    expect(new Set(labels).size).toBe(5)
    expect(feelPhrase(4)).toBe('Felt good')
    expect(feelPhrase(3)).toBe('Felt OK')
    expect(feelPhrase(1, 'session')).toBe('Workout felt terrible')
  })
})
