import { describe, expect, it } from 'vitest'
import { REOPEN_WINDOW_MS, createReopenQueue, dockVisible, reopenRoute } from './workoutDock'

describe('workout dock', () => {
  it('shows while a rest runs off the workout, and inside it only once the timer is collapsed', () => {
    expect(dockVisible({ resting: true, onSession: false, minimised: false })).toBe(true)
    expect(dockVisible({ resting: true, onSession: true, minimised: true })).toBe(true)
    expect(dockVisible({ resting: true, onSession: true, minimised: false })).toBe(false)
    expect(dockVisible({ resting: false, onSession: false, minimised: true })).toBe(false)
  })
})

describe('reopening the workout when a rest ends', () => {
  const expiry = { sessionId: 's1', nextExerciseId: 'row', endedAt: 1_000 }

  it('opens the workout at the exercise up next from another screen', () => {
    expect(reopenRoute(expiry, '/you/progress', 2_000)).toEqual({ to: '/session/s1/next/row', replace: false })
  })

  it('advances in place when that workout is already open', () => {
    expect(reopenRoute(expiry, '/session/s1', 2_000)).toEqual({ to: '/session/s1/next/row', replace: true })
  })

  it('opens another workout rather than replacing the one on screen', () => {
    expect(reopenRoute(expiry, '/session/s2', 2_000)?.replace).toBe(false)
  })

  it('does not drag the athlete back to a rest that ended long ago', () => {
    expect(reopenRoute(expiry, '/', 1_000 + REOPEN_WINDOW_MS + 1)).toBeNull()
  })

  it('hands each expiry out once', () => {
    const q = createReopenQueue()
    q.expired(expiry)
    expect(q.take()).toEqual(expiry)
    expect(q.take()).toBeNull()
  })

  it('clearing another workout leaves this one’s reopen waiting', () => {
    const q = createReopenQueue()
    q.expired(expiry)
    q.clear('s2')
    expect(q.peek()).toEqual(expiry)
    q.clear('s1')
    expect(q.peek()).toBeNull()
  })
})
