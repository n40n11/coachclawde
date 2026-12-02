import { useEffect, useMemo, useState } from 'react'
import { useAppStore } from '../store/useAppStore'
import { computeMuscleStates } from '../lib/muscleState'
import { musclePrefs } from '../lib/musclePrefs'

const REFRESH_MS = 5 * 60_000

export function useMuscleStates() {
  const sessions = useAppStore((s) => s.loggedSessions)
  const profile = useAppStore((s) => s.profile)
  const prefs = musclePrefs(profile)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') setNow(Date.now())
    }
    const id = setInterval(tick, REFRESH_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])

  const { recoverySpeed, baselineFrom } = prefs
  const bodyweightKg = profile.weightKg
  const result = useMemo(
    () => computeMuscleStates({ sessions, now, bodyweightKg, prefs: { recoverySpeed, baselineFrom } }),
    [sessions, now, bodyweightKg, recoverySpeed, baselineFrom],
  )
  return { ...result, prefs, now }
}
