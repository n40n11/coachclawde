import type { SetClock, TimerState } from '../types'
import type { RestExpiry } from './workoutDock'


export const IDLE_TIMER: TimerState = { isActive: false, endTime: null, durationSeconds: 0, label: '' }

export function settleRest(timer: TimerState, setClock: SetClock | null, now: number): { timer: TimerState; setClock: SetClock | null; ended: boolean } {
  if (!timer.isActive || !timer.endTime || timer.endTime > now) return { timer, setClock, ended: false }
  return {
    timer: IDLE_TIMER,
    setClock: timer.sessionId ? { sessionId: timer.sessionId, startedAt: timer.endTime } : setClock,
    ended: true,
  }
}

export interface RestTimerDeps {
  now: () => number
  alert: { start: (endTime: number, body: string, url: string) => void; stop: () => void }
  alertUrl: (timer: TimerState) => string
  getState: () => { timer: TimerState; setClock: SetClock | null }
  setState: (patch: { timer?: TimerState; setClock?: SetClock | null }) => void
  expired?: (expiry: RestExpiry) => void
  cancelled?: (sessionId?: string) => void
}

export function createRestTimer(deps: RestTimerDeps) {
  function tick() {
    const { timer, setClock } = deps.getState()
    const settled = settleRest(timer, setClock, deps.now())
    if (!settled.ended) return
    deps.alert.stop()
    deps.setState({ timer: settled.timer, setClock: settled.setClock })
    if (timer.sessionId && timer.endTime) {
      deps.expired?.({ sessionId: timer.sessionId, nextExerciseId: timer.nextExerciseId, endedAt: timer.endTime })
    }
  }

  return {
    start(seconds: number, label: string, sessionId?: string, nextExerciseId?: string) {
      const endTime = deps.now() + seconds * 1000
      const timer: TimerState = { isActive: true, endTime, durationSeconds: seconds, label, sessionId, nextExerciseId }
      deps.cancelled?.(sessionId)
      deps.alert.start(endTime, label, deps.alertUrl(timer))
      deps.setState({ timer })
    },

    skip() {
      const { sessionId } = deps.getState().timer
      deps.alert.stop()
      deps.cancelled?.(sessionId)
      deps.setState({ timer: IDLE_TIMER, ...(sessionId ? { setClock: { sessionId, startedAt: deps.now() } } : {}) })
    },

    cancel(sessionId: string) {
      deps.cancelled?.(sessionId)
      const { timer } = deps.getState()
      if (timer.sessionId !== sessionId) return
      deps.alert.stop()
      deps.setState({ timer: IDLE_TIMER })
    },

    tick,

    restore() {
      tick()
      const { timer } = deps.getState()
      if (!timer.isActive || !timer.endTime) return
      deps.alert.start(timer.endTime, timer.label, deps.alertUrl(timer))
    },
  }
}

export type RestTimer = ReturnType<typeof createRestTimer>
