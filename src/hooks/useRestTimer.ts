import { useEffect, useState } from 'react'
import { useAppStore } from '../store/useAppStore'
import { restAlarm, watchVisibilityForRestAlarm } from '../lib/restAlerts'
import { restAlertUrl } from '../lib/alertLink'
import { createRestTimer } from '../lib/restTimer'
import { createReopenQueue } from '../lib/workoutDock'

export const restReopen = createReopenQueue()

const restTimer = createRestTimer({
  now: () => Date.now(),
  alert: restAlarm,
  alertUrl: (t) => restAlertUrl(t.sessionId, t.nextExerciseId, window.location.pathname),
  getState: () => useAppStore.getState(),
  setState: (patch) => useAppStore.setState(patch),
  expired: restReopen.expired,
  cancelled: restReopen.clear,
})

let wired = false

function wireUp() {
  if (wired || typeof document === 'undefined') return
  wired = true
  watchVisibilityForRestAlarm()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') restTimer.tick()
  })
  window.addEventListener('pageshow', () => restTimer.tick())
  restTimer.restore()
}

export function useRestTimer() {
  const timer = useAppStore((s) => s.timer)
  const [remaining, setRemaining] = useState(() => timer.isActive && timer.endTime ? Math.max(0, Math.ceil((timer.endTime - Date.now()) / 1000)) : 0)

  useEffect(wireUp, [])

  useEffect(() => {
    if (!timer.isActive || !timer.endTime) return
    const endTime = timer.endTime

    const update = () => {
      setRemaining(Math.max(0, Math.ceil((endTime - Date.now()) / 1000)))
      restTimer.tick()
    }

    update()
    const id = setInterval(update, 250)
    return () => clearInterval(id)
  }, [timer.isActive, timer.endTime])

  const progress = timer.durationSeconds > 0
    ? 1 - remaining / timer.durationSeconds
    : 0

  return {
    remaining,
    progress,
    isActive: timer.isActive,
    label: timer.label,
    sessionId: timer.sessionId,
    nextExerciseId: timer.nextExerciseId,
    startTimer: restTimer.start,
    skipTimer: restTimer.skip,
    cancelTimer: restTimer.cancel,
  }
}
