import { addDays, parseISO } from 'date-fns'
import type { LoggedSession, PlannedSession, WeekPlan } from '../types'
import { getMonday, toLocalISODate } from './weekUtils'


export type PlannedStatus = 'to-do' | 'in-progress' | 'done' | 'swapped'

export interface WeekStatus {
  sessions: { session: PlannedSession; status: PlannedStatus; log?: LoggedSession }[]
  done: number
  total: number
}

const RANK: Record<LoggedSession['status'], number> = { complete: 0, 'in-progress': 1, skipped: 2 }

export function logForSession(plan: WeekPlan, sessionId: string, logs: LoggedSession[]): LoggedSession | undefined {
  const end = toLocalISODate(addDays(parseISO(plan.weekStartDate), 6))
  const inWeek = (date: string) => date >= plan.weekStartDate && date <= end
  return logs
    .filter((l) => l.plannedSessionId === sessionId && (l.weekPlanId === plan.id || inWeek(l.date)))
    .sort((a, b) => RANK[a.status] - RANK[b.status])[0]
}

export function statusOf(log: LoggedSession | undefined): PlannedStatus {
  if (!log || log.status === 'skipped') return 'to-do'
  if (log.status === 'in-progress') return 'in-progress'
  return log.outcome === 'substituted' ? 'swapped' : 'done'
}

export function weekStatus(plan: WeekPlan, logs: LoggedSession[]): WeekStatus {
  const sessions = plan.sessions.map((session) => {
    const log = logForSession(plan, session.id, logs)
    return { session, status: statusOf(log), log }
  })
  const done = sessions.filter((s) => s.status === 'done' || s.status === 'swapped').length
  return { sessions, done, total: sessions.length }
}

export function logWeekStart(log: LoggedSession): string {
  return toLocalISODate(getMonday(parseISO(log.completedAt ?? log.date)))
}
