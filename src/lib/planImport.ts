import { addDays, format, parseISO } from 'date-fns'
import type { DayOfWeek, LoggedSession, PlannedSession, WeekPlan } from '../types'
import { importPlanFromJson } from './export'
import { WEEK_DAYS_MON, toLocalISODate } from './weekUtils'
import { logForSession, statusOf } from './weekStatus'


export interface PlacedPlan {
  plan: WeekPlan
  replaces?: string
  warnings: string[]
}

export interface PlaceOptions {
  weekStart: string
  days: DayOfWeek[]
  notes: string
  plans: WeekPlan[]
  logs: LoggedSession[]
}

const dayOf = (iso: string): DayOfWeek => WEEK_DAYS_MON[(parseISO(iso).getDay() + 6) % 7]

export function placePlan(plan: WeekPlan, opts: PlaceOptions): PlacedPlan {
  const { weekStart } = opts
  const weekEnd = toLocalISODate(addDays(parseISO(weekStart), 6))
  const warnings: string[] = []

  const sessions: PlannedSession[] = plan.sessions.map((s) => {
    if (s.date >= weekStart && s.date <= weekEnd) return { ...s, dayOfWeek: dayOf(s.date) }
    const day = WEEK_DAYS_MON.indexOf(dayOf(s.date))
    const date = toLocalISODate(addDays(parseISO(weekStart), day))
    warnings.push(`“${s.title}” was dated ${s.date}, outside this week, so it’s moved to ${format(parseISO(date), 'EEE d MMM')}.`)
    return { ...s, date, dayOfWeek: dayOf(date) }
  })

  const existing = opts.plans.find((p) => p.weekStartDate === weekStart)
  const kept = existing
    ? existing.sessions.filter((s) => statusOf(logForSession(existing, s.id, opts.logs)) !== 'to-do')
    : []
  const id = existing?.id ?? (opts.plans.some((p) => p.id === plan.id) ? `plan-${weekStart}` : plan.id)

  return {
    plan: {
      ...plan,
      id,
      weekStartDate: weekStart,
      availableDays: opts.days,
      userNotes: opts.notes,
      sessions: [...kept, ...sessions],
    },
    replaces: existing?.id,
    warnings,
  }
}

export function importPlan(json: string, opts: PlaceOptions): PlacedPlan {
  return placePlan(importPlanFromJson(json), opts)
}
