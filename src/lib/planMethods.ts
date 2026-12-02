import type { WeekPlan } from '../types'
import { addDays, getMonday, toLocalISODate, WEEK_DAYS_MON } from './weekUtils'
import { unscopeSessionId } from './planIds'

export type PlanMethod = 'generate' | 'repeat' | 'convert' | 'program'

export const PLAN_METHODS: PlanMethod[] = ['generate', 'repeat', 'convert', 'program']

export function normalizeMethod(m: string | null | undefined): PlanMethod | null {
  if (m === 'modify') return 'repeat'
  return PLAN_METHODS.find((x) => x === m) ?? null
}

export function orderMethods(remembered: string | null | undefined): PlanMethod[] {
  const last = normalizeMethod(remembered)
  if (!last) return PLAN_METHODS
  return [last, ...PLAN_METHODS.filter((m) => m !== last)]
}

export function latestPlan(plans: WeekPlan[]): WeekPlan | undefined {
  return [...plans].sort((a, b) => b.weekStartDate.localeCompare(a.weekStartDate))[0]
}

const parseISO = (d: string) => new Date(`${d}T00:00:00`)

export function repeatTargetMonday(source: WeekPlan, now: Date): Date {
  const thisMonday = getMonday(now)
  const after = addDays(parseISO(source.weekStartDate), 7)
  if (after.getTime() > thisMonday.getTime()) return after
  const today = toLocalISODate(now)
  const offsets = source.sessions.map((s) => Math.round((parseISO(s.date).getTime() - parseISO(source.weekStartDate).getTime()) / 86_400_000))
  const anyPast = offsets.some((o) => toLocalISODate(addDays(thisMonday, o)) < today)
  return anyPast ? addDays(thisMonday, 7) : thisMonday
}

export function repeatPlan(source: WeekPlan, targetMonday: Date, now: Date = new Date()): WeekPlan {
  const target = toLocalISODate(targetMonday)
  const shift = Math.round((targetMonday.getTime() - parseISO(source.weekStartDate).getTime()) / 86_400_000)
  return {
    id: `plan-${target}`,
    weekStartDate: target,
    availableDays: source.availableDays,
    userNotes: source.userNotes,
    createdAt: now.toISOString(),
    sessions: source.sessions.map((s) => {
      const date = toLocalISODate(addDays(parseISO(s.date), shift))
      return {
        ...s,
        id: unscopeSessionId(s.id, source.weekStartDate),
        date,
        dayOfWeek: WEEK_DAYS_MON[(parseISO(date).getDay() + 6) % 7],
      }
    }),
  }
}
