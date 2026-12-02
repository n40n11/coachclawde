import type { SetClock, TimerState } from '../types'


export const IDLE_TIMER: TimerState = { isActive: false, endTime: null, durationSeconds: 0, label: '' }

export function settleRest(timer: TimerState, setClock: SetClock | null, now: number): { timer: TimerState; setClock: SetClock | null; ended: boolean } {
  if (!timer.isActive || !timer.endTime || timer.endTime > now) return { timer, setClock, ended: false }
  return {
    timer: IDLE_TIMER,
    setClock: timer.sessionId ? { sessionId: timer.sessionId, startedAt: timer.endTime } : setClock,
    ended: true,
  }
}

export interface ToneHandle {
  cancel: () => void
}

export interface RestTimerDeps {
  now: () => number
  scheduleTone: (seconds: number) => ToneHandle
  alert: { start: (endTime: number, body: string, url: string) => void; stop: () => void }
  alertUrl: (timer: TimerState) => string
  getState: () => { timer: TimerState; setClock: SetClock | null }
  setState: (patch: { timer?: TimerState; setClock?: SetClock | null }) => void
}

const MIN_TONE_SECONDS = 0.5

export function createRestTimer(deps: RestTimerDeps) {
  let tone: ToneHandle | null = null

  function cancelTone() {
    tone?.cancel()
    tone = null
  }

  function scheduleFor(endTime: number) {
    cancelTone()
    const left = (endTime - deps.now()) / 1000
    if (left > MIN_TONE_SECONDS) tone = deps.scheduleTone(left)
  }

  function tick() {
    const { timer, setClock } = deps.getState()
    const settled = settleRest(timer, setClock, deps.now())
    if (!settled.ended) return
    tone = null
    deps.alert.stop()
    deps.setState({ timer: settled.timer, setClock: settled.setClock })
  }

  return {
    start(seconds: number, label: string, sessionId?: string, nextExerciseId?: string) {
      const endTime = deps.now() + seconds * 1000
      const timer: TimerState = { isActive: true, endTime, durationSeconds: seconds, label, sessionId, nextExerciseId }
      cancelTone()
      tone = deps.scheduleTone(seconds)
      deps.alert.start(endTime, label, deps.alertUrl(timer))
      deps.setState({ timer })
    },

    skip() {
      const { sessionId } = deps.getState().timer
      cancelTone()
      deps.alert.stop()
      deps.setState({ timer: IDLE_TIMER, ...(sessionId ? { setClock: { sessionId, startedAt: deps.now() } } : {}) })
    },

    tick,

    restore() {
      tick()
      const { timer } = deps.getState()
      if (!timer.isActive || !timer.endTime) return
      scheduleFor(timer.endTime)
      deps.alert.start(timer.endTime, timer.label, deps.alertUrl(timer))
    },

    retime() {
      if (!tone) return
      const { timer } = deps.getState()
      if (timer.isActive && timer.endTime) scheduleFor(timer.endTime)
      else cancelTone()
    },
  }
}

export type RestTimer = ReturnType<typeof createRestTimer>
