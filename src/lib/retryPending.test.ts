import { describe, expect, it } from 'vitest'
import { retryPendingOnReturn } from './retryPending'
import { flushOutbox, recordChange, type Pusher, type SyncedData } from './outbox'
import { DEFAULT_PROFILE } from './profileData'
import type { LoggedSession } from '../types'

const set = { id: 'w1', plannedSessionId: 's-w1', weekPlanId: 'p1', date: '2026-11-30', type: 'weights', title: 'Upper', startedAt: '2026-11-30T10:00:00.000Z', status: 'in-progress' } as LoggedSession
const data: SyncedData = { profile: DEFAULT_PROFILE, weekPlans: [], loggedSessions: [set] }

/**
 * A phone in the gym: one set logged offline sits in the outbox, an in-memory
 * database stands in for Supabase, and `window` / `document` are plain event
 * targets.
 */
function phone() {
  const db = { offline: true, received: [] as string[] }
  const push: Pusher = {
    profile: async () => {},
    plan: async () => {},
    session: async (s) => {
      if (db.offline) throw new Error('offline')
      db.received.push(s.id)
    },
    deleteSession: async () => {},
  }
  const app = { outbox: recordChange([], 'sessions', 'w1', 'upsert'), pushes: 0 }
  const win = new EventTarget()
  const doc = Object.assign(new EventTarget(), { visibilityState: 'hidden' })
  const stop = retryPendingOnReturn({
    win,
    doc,
    isOnline: () => !db.offline,
    hasPending: () => app.outbox.length > 0,
    push: async () => {
      app.pushes++
      app.outbox = await flushOutbox(app.outbox, data, push)
    },
  })
  const settle = () => new Promise((r) => setTimeout(r, 0))
  const comeOnline = async () => {
    db.offline = false
    win.dispatchEvent(new Event('online'))
    await settle()
  }
  const reopen = async () => {
    doc.visibilityState = 'visible'
    doc.dispatchEvent(new Event('visibilitychange'))
    await settle()
  }
  return { db, app, win, doc, stop, comeOnline, reopen, settle }
}

describe('retryPendingOnReturn', () => {
  it('sends changes that failed to push when the device comes back online', async () => {
    const p = phone()
    await p.comeOnline()
    expect(p.db.received).toEqual(['w1'])
  })

  it('sends them when the app returns to the foreground', async () => {
    const p = phone()
    p.db.offline = false // signal came back while the app was in the background
    await p.reopen()
    expect(p.db.received).toEqual(['w1'])
  })

  it('empties the outbox once the retry pushes the change', async () => {
    const p = phone()
    await p.comeOnline()
    expect(p.app.outbox).toEqual([])
  })

  it('waits for a signal when the app returns while still offline', async () => {
    const p = phone()
    await p.reopen()
    expect(p.app.pushes).toBe(0)
    expect(p.app.outbox).toHaveLength(1)
  })

  it('pushes once when the signal comes back as the app reopens', async () => {
    const p = phone()
    p.db.offline = false
    p.win.dispatchEvent(new Event('online'))
    p.doc.visibilityState = 'visible'
    p.doc.dispatchEvent(new Event('visibilitychange'))
    await p.settle()
    expect(p.app.pushes).toBe(1)
    expect(p.db.received).toEqual(['w1'])
  })

  it('stops retrying after sign-out', async () => {
    const p = phone()
    p.stop()
    await p.comeOnline()
    expect(p.db.received).toEqual([])
  })
})
