const SAFE = /^[\w.-]{1,80}$/

export function restAlertUrl(sessionId: string | undefined, nextExerciseId: string | undefined, fallback: string): string {
  if (!sessionId || !SAFE.test(sessionId)) return fallback
  const session = `/session/${sessionId}`
  return nextExerciseId && SAFE.test(nextExerciseId) ? `${session}/next/${nextExerciseId}` : session
}

export const isAcceptedAlertUrl = (url: string) => /^\/[\w\-/.]{0,199}$/.test(url)
