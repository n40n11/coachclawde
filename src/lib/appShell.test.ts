import { describe, expect, it } from 'vitest'
import { activeDestination, bootScreen, pickNextWorkout, shellFixtures, showsBetaBanner } from './appShell'
import type { LoggedSession, PlannedSession, WeekPlan } from '../types'

describe('bootScreen', () => {
  const base = { configured: true, loading: false, identity: 'u1', pulled: true, hasLocalData: true, pathname: '/' }

  it('opens the app straight away in local mode', () => {
    expect(bootScreen({ ...base, configured: false, loading: true, identity: null })).toBe('app')
  })

  it('shows the navigation while a first pull on a new device is still loading', () => {
    expect(bootScreen({ ...base, pulled: false, hasLocalData: false })).toBe('shell')
  })

  it('shows the navigation while a slow sign-in check runs for an athlete with saved data', () => {
    expect(bootScreen({ ...base, loading: true, identity: null })).toBe('shell')
  })

  it('keeps the splash for a sign-in check with nothing saved on the device', () => {
    expect(bootScreen({ ...base, loading: true, identity: null, hasLocalData: false })).toBe('splash')
  })

  it('keeps the splash on onboarding, which has no navigation', () => {
    expect(bootScreen({ ...base, pulled: false, hasLocalData: false, pathname: '/onboarding' })).toBe('splash')
  })

  it('sends a signed-out visitor to sign in', () => {
    expect(bootScreen({ ...base, identity: null, hasLocalData: false })).toBe('login')
  })

  it('opens the app once the data has arrived', () => {
    expect(bootScreen(base)).toBe('app')
  })
})

describe('activeDestination', () => {
  it('selects Feed on the home screen', () => {
    expect(activeDestination('/')).toBe('feed')
  })

  it('selects the You section that is open, including its sub-pages', () => {
    expect(activeDestination('/you/progress')).toBe('progress')
    expect(activeDestination('/you/progress/best-efforts')).toBe('progress')
    expect(activeDestination('/you/recovery')).toBe('recovery')
    expect(activeDestination('/you/past-activities')).toBe('past-activities')
  })

  it('selects nothing on screens outside the four destinations', () => {
    expect(activeDestination('/workout')).toBeNull()
    expect(activeDestination('/settings')).toBeNull()
    expect(activeDestination('/feedback')).toBeNull()
  })
})

describe('showsBetaBanner', () => {
  it('shows on the main screens', () => {
    for (const path of ['/', '/workout', '/you/progress', '/settings']) expect(showsBetaBanner(path)).toBe(true)
  })

  it('hides where leaving for WhatsApp would interrupt a task', () => {
    for (const path of ['/session/abc', '/plan', '/program/edit', '/onboarding']) expect(showsBetaBanner(path)).toBe(false)
  })
})

describe('shellFixtures', () => {
  it('turns on the requested fixtures in a demo build', () => {
    expect([...shellFixtures('?fixtures=dock,social', true)].sort()).toEqual(['dock', 'social'])
  })

  it('ignores unknown names', () => {
    expect([...shellFixtures('?fixtures=dock,bogus', true)]).toEqual(['dock'])
  })

  it('never turns fixtures on in a production build', () => {
    expect(shellFixtures('?fixtures=dock', false).size).toBe(0)
  })
})

describe('pickNextWorkout', () => {
  const session = (id: string, date: string): PlannedSession => ({
    id, date, dayOfWeek: 'Mon', type: 'weights', title: id, focus: '', estimatedMinutes: 45, intensity: 'moderate', warmup: '',
  })
  const plan = (sessions: PlannedSession[]): WeekPlan => ({
    id: 'p', weekStartDate: '2026-11-30', availableDays: [], userNotes: '', createdAt: '', sessions,
  })
  const log = (plannedSessionId: string, status: LoggedSession['status']): LoggedSession =>
    ({ id: 'l-' + plannedSessionId, plannedSessionId, weekPlanId: 'p', date: '2026-12-01', status, startedAt: '2026-12-01T08:00:00Z' } as LoggedSession)

  it('resumes a workout in progress first', () => {
    const current = log('b', 'in-progress')
    expect(pickNextWorkout(plan([session('a', '2026-12-02')]), [], current, '2026-12-02')).toEqual({ kind: 'resume', session: current })
  })

  it('starts the earliest session from today on that is not done', () => {
    const p = plan([session('a', '2026-12-01'), session('c', '2026-12-04'), session('b', '2026-12-02')])
    expect(pickNextWorkout(p, [log('b', 'complete')], undefined, '2026-12-02')).toEqual({ kind: 'start', session: p.sessions[1] })
  })

  it('reports no plan, and a finished week, for the empty states', () => {
    expect(pickNextWorkout(null, [], undefined, '2026-12-02')).toEqual({ kind: 'no-plan' })
    const p = plan([session('a', '2026-12-01')])
    expect(pickNextWorkout(p, [log('a', 'complete')], undefined, '2026-12-02')).toEqual({ kind: 'week-done' })
  })

  it('has nothing to start when only missed sessions are left', () => {
    const p = plan([session('a', '2026-12-01')])
    expect(pickNextWorkout(p, [], undefined, '2026-12-02')).toEqual({ kind: 'none-upcoming' })
  })
})
