import { describe, expect, it } from 'vitest'
import { IDLE_TIMER, createRestTimer } from './restTimer'
import { createReopenQueue } from './workoutDock'
import type { SetClock, TimerState } from '../types'

function setup(state: { timer: TimerState; setClock: SetClock | null } = { timer: IDLE_TIMER, setClock: null }) {
  let now = 1_000_000
  const alerts: { start: { endTime: number; body: string; url: string }[]; stops: number } = { start: [], stops: 0 }
  const clockStarts: SetClock[] = []
  const store = { ...state }
  const reopen = createReopenQueue()
  const rest = createRestTimer({
    now: () => now,
    alert: {
      start: (endTime, body, url) => alerts.start.push({ endTime, body, url }),
      stop: () => { alerts.stops++ },
    },
    alertUrl: (t) => `/session/${t.sessionId}/next/${t.nextExerciseId}`,
    getState: () => store,
    setState: (patch) => {
      if (patch.setClock) clockStarts.push(patch.setClock)
      Object.assign(store, patch)
    },
    expired: reopen.expired,
    cancelled: reopen.clear,
  })
  return { rest, store, alerts, clockStarts, reopen, advance: (ms: number) => (now += ms) }
}

const running = (endTime: number): TimerState => ({
  isActive: true, endTime, durationSeconds: 60, label: 'Up next: Squat · set 2', sessionId: 's1', nextExerciseId: 'squat',
})

describe('rest timer', () => {
  it('restoring a rest that’s still running arms the rest alert for its end', () => {
    const t = setup({ timer: running(1_000_000 + 40_000), setClock: null })
    t.rest.restore()
    expect(t.alerts.start).toEqual([{ endTime: 1_040_000, body: 'Up next: Squat · set 2', url: '/session/s1/next/squat' }])
    expect(t.store.timer.isActive).toBe(true)
    expect(t.reopen.peek()).toBeNull()
  })

  it('a rest that ended while the app was in the background starts the set clock once and queues one reopen', () => {
    const t = setup({ timer: running(1_000_000 - 30_000), setClock: null })
    t.rest.restore()
    t.rest.tick()
    t.rest.tick()
    expect(t.clockStarts).toEqual([{ sessionId: 's1', startedAt: 970_000 }])
    expect(t.store.timer.isActive).toBe(false)
    expect(t.reopen.take()).toEqual({ sessionId: 's1', nextExerciseId: 'squat', endedAt: 970_000 })
    expect(t.reopen.take()).toBeNull()
  })

  it('when a rest ends, the set clock starts and the workout reopens exactly once, however many screens show the timer', () => {
    const t = setup()
    t.rest.start(60, 'Up next: Squat · set 2', 's1', 'squat')
    t.advance(60_000)
    for (let screen = 0; screen < 4; screen++) t.rest.tick()
    expect(t.clockStarts).toEqual([{ sessionId: 's1', startedAt: 1_060_000 }])
    expect(t.alerts.stops).toBe(1)
    expect(t.reopen.take()).toMatchObject({ sessionId: 's1', nextExerciseId: 'squat' })
    expect(t.reopen.take()).toBeNull()
  })

  it('skipping a rest cancels the alert and leaves nothing to reopen', () => {
    const t = setup()
    t.rest.start(60, 'Up next: Squat · set 2', 's1', 'squat')
    t.advance(10_000)
    t.rest.skip()
    t.advance(60_000)
    t.rest.tick()
    expect(t.alerts.stops).toBe(1)
    expect(t.store.timer.isActive).toBe(false)
    expect(t.clockStarts).toEqual([{ sessionId: 's1', startedAt: 1_010_000 }])
    expect(t.reopen.peek()).toBeNull()
  })

  it('ending the workout clears a reopen still waiting from its last rest', () => {
    const t = setup({ timer: running(1_000_000 - 1_000), setClock: null })
    t.rest.tick()
    expect(t.reopen.peek()).not.toBeNull()
    t.rest.cancel('s1')
    expect(t.reopen.peek()).toBeNull()
  })

  it('cancelling another workout’s rest leaves this one running', () => {
    const t = setup({ timer: running(1_000_000 + 30_000), setClock: null })
    t.rest.cancel('other')
    expect(t.store.timer.isActive).toBe(true)
    t.rest.cancel('s1')
    expect(t.store.timer.isActive).toBe(false)
    expect(t.clockStarts).toEqual([])
  })
})
