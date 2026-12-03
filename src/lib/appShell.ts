import type { LoggedSession, PlannedSession, WeekPlan } from '../types'
import { weekStatus } from './weekStatus'

export type BootScreen = 'app' | 'shell' | 'splash' | 'login'

export function bootScreen(s: {
  configured: boolean
  loading: boolean
  identity: string | null
  pulled: boolean
  hasLocalData: boolean
  pathname: string
}): BootScreen {
  if (!s.configured) return 'app'
  const waiting = s.loading || (s.identity !== null && !s.pulled && !s.hasLocalData)
  if (waiting) {
    const likelySignedIn = s.identity !== null || s.hasLocalData
    return likelySignedIn && !s.pathname.startsWith('/onboarding') ? 'shell' : 'splash'
  }
  return s.identity ? 'app' : 'login'
}

export type Destination = 'feed' | 'progress' | 'recovery' | 'past-activities'

export const DESTINATIONS: { id: Destination; path: string; label: string }[] = [
  { id: 'feed', path: '/', label: 'Feed' },
  { id: 'progress', path: '/you/progress', label: 'Progress' },
  { id: 'recovery', path: '/you/recovery', label: 'Recovery' },
  { id: 'past-activities', path: '/you/past-activities', label: 'Past Activities' },
]

export function activeDestination(pathname: string): Destination | null {
  if (pathname === '/') return 'feed'
  const match = DESTINATIONS.find((d) => d.path !== '/' && (pathname === d.path || pathname.startsWith(d.path + '/')))
  return match?.id ?? null
}

const NO_BANNER = ['/session/', '/plan', '/program/edit', '/onboarding']

export function showsBetaBanner(pathname: string): boolean {
  return !NO_BANNER.some((p) => pathname.startsWith(p))
}

export type ShellFixture = 'dock' | 'social'
const FIXTURES: ShellFixture[] = ['dock', 'social']

export function shellFixtures(search: string, demoBuild: boolean): Set<ShellFixture> {
  if (!demoBuild) return new Set()
  const names = new URLSearchParams(search).get('fixtures')?.split(',') ?? []
  return new Set(FIXTURES.filter((f) => names.includes(f)))
}

export type NextWorkout =
  | { kind: 'resume'; session: LoggedSession }
  | { kind: 'start'; session: PlannedSession }
  | { kind: 'no-plan' }
  | { kind: 'week-done' }
  | { kind: 'none-upcoming' }

export function pickNextWorkout(
  plan: WeekPlan | null | undefined,
  logs: LoggedSession[],
  current: LoggedSession | undefined,
  today: string,
): NextWorkout {
  if (current) return { kind: 'resume', session: current }
  if (!plan) return { kind: 'no-plan' }
  const pending = weekStatus(plan, logs).sessions
    .filter((x) => x.status === 'to-do' || x.status === 'in-progress')
    .map((x) => x.session)
  if (pending.length === 0) return { kind: 'week-done' }
  const next = pending.filter((s) => s.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0]
  return next ? { kind: 'start', session: next } : { kind: 'none-upcoming' }
}
