import { useEffect, useState } from 'react'
import { useAppStore } from '../store/useAppStore'
import { useRestTimer } from './useRestTimer'
import type { LoggedSession } from '../types'

const STALE_MS = 8 * 60 * 60 * 1000

export function useLiveWorkout(now: number): LoggedSession | undefined {
  const sessions = useAppStore((s) => s.loggedSessions)
  return sessions
    .filter((s) => s.status === 'in-progress' && s.plannedSessionId && now - Date.parse(s.startedAt) < STALE_MS)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0]
}

export function useNow(on: boolean, everyMs = 500): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!on) return
    const id = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(id)
  }, [on, everyMs])
  return now
}

export function useCurrentWorkout(now: number): LoggedSession | undefined {
  const live = useLiveWorkout(now)
  const sessions = useAppStore((s) => s.loggedSessions)
  const { isActive: resting, sessionId: restSession } = useRestTimer()
  if (resting && restSession && live?.plannedSessionId !== restSession) {
    return sessions.find((s) => s.status === 'in-progress' && s.plannedSessionId === restSession) ?? live
  }
  return live
}
