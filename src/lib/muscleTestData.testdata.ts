import type { LoggedSession, LoggedSet } from '../types'

export const HOUR = 3_600_000
export const DAY = 24 * HOUR
export const T0 = Date.parse('2026-06-01T18:00:00.000Z')

export type SetSpec = [kg: number | undefined, reps: number] | { seconds: number } | { skipped: true }

export function lifted(
  id: string,
  at: number,
  exercises: [name: string, sets: SetSpec[]][],
  extra: Partial<LoggedSession> = {},
): LoggedSession {
  const iso = new Date(at).toISOString()
  return {
    id,
    plannedSessionId: `planned-${id}`,
    weekPlanId: 'plan',
    date: iso.slice(0, 10),
    type: 'weights',
    title: 'Session',
    focus: '',
    startedAt: new Date(at - HOUR).toISOString(),
    completedAt: iso,
    status: 'complete',
    loggedExercises: exercises.map(([name, sets], i) => ({
      plannedExerciseId: `${id}-ex-${i}`,
      name,
      sets: sets.map((spec, setIndex): LoggedSet => {
        if ('skipped' in spec) return { setIndex, targetReps: '8', completed: false, skipped: true }
        if ('seconds' in spec) return { setIndex, targetReps: '', actualSeconds: spec.seconds, completed: true, skipped: false }
        const [kg, reps] = spec
        return { setIndex, targetReps: String(reps), actualReps: reps, weightKg: kg, completed: true, skipped: false }
      }),
    })),
    ...extra,
  }
}

export function sets(n: number, kg: number | undefined, reps: number): SetSpec[] {
  return Array.from({ length: n }, () => [kg, reps] as SetSpec)
}
