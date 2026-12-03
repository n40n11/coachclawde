import type { LoggedExercise, LoggedSession, Rating } from '../types'

export const FEEL_RATINGS: readonly Rating[] = [1, 2, 3, 4, 5]

export const FEEL_LABELS: Record<Rating, string> = {
  1: 'Terrible',
  2: 'Poor',
  3: 'OK',
  4: 'Good',
  5: 'Great',
}

export type FeelScope = 'exercise' | 'session'

export function readFeel(value: unknown): Rating | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5
    ? (value as Rating)
    : undefined
}

export function exerciseFeel(exercise: Pick<LoggedExercise, 'feel'>): Rating | undefined {
  return readFeel(exercise.feel)
}

export function sessionFeel(session: Pick<LoggedSession, 'feelings'>): Rating | undefined {
  return readFeel(session.feelings)
}

export function feelPhrase(rating: Rating, scope: FeelScope = 'exercise'): string {
  const label = rating === 3 ? FEEL_LABELS[rating] : FEEL_LABELS[rating].toLowerCase()
  return scope === 'session' ? `Workout felt ${label}` : `Felt ${label}`
}

export interface SessionFeels {
  session?: Rating
  exercises: { plannedExerciseId: string; name: string; feel?: Rating }[]
}

export function sessionFeels(session: Pick<LoggedSession, 'feelings' | 'loggedExercises'>): SessionFeels {
  const overall = sessionFeel(session)
  return {
    ...(overall ? { session: overall } : {}),
    exercises: (session.loggedExercises ?? []).map((e) => {
      const feel = exerciseFeel(e)
      return { plannedExerciseId: e.plannedExerciseId, name: e.name, ...(feel ? { feel } : {}) }
    }),
  }
}

export function withExerciseFeel(
  exercises: LoggedExercise[],
  plannedExerciseId: string,
  feel: Rating | undefined,
): LoggedExercise[] {
  if (!exercises.some((e) => e.plannedExerciseId === plannedExerciseId)) return exercises
  return exercises.map((e) => {
    if (e.plannedExerciseId !== plannedExerciseId) return e
    const { feel: _previous, ...rest } = e
    void _previous
    return feel ? { ...rest, feel } : rest
  })
}
