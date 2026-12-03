import { useCallback } from 'react'
import { exerciseFeel, withExerciseFeel } from '../lib/exerciseFeel'
import { useAppStore } from '../store/useAppStore'
import type { Rating } from '../types'

export function useExerciseFeel(
  loggedSessionId: string,
  plannedExerciseId: string,
): [Rating | undefined, (feel: Rating | undefined) => void] {
  const exercise = useAppStore((s) =>
    s.loggedSessions.find((l) => l.id === loggedSessionId)?.loggedExercises
      ?.find((e) => e.plannedExerciseId === plannedExerciseId),
  )
  const setFeel = useCallback((feel: Rating | undefined) => {
    const { loggedSessions, updateLoggedSession } = useAppStore.getState()
    const exercises = loggedSessions.find((l) => l.id === loggedSessionId)?.loggedExercises
    if (!exercises) return
    const next = withExerciseFeel(exercises, plannedExerciseId, feel)
    if (next !== exercises) updateLoggedSession(loggedSessionId, { loggedExercises: next })
  }, [loggedSessionId, plannedExerciseId])
  return [exercise ? exerciseFeel(exercise) : undefined, setFeel]
}
