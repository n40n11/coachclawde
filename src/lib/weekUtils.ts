import type { DayOfWeek } from '../types'

export const WEEK_DAYS: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export const WEEK_DAYS_MON: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function toLocalISODate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDays(date: Date, n: number): Date {
  const d = new Date(date)
  d.setDate(d.getDate() + n)
  return d
}

export function getMonday(date: Date = new Date()): Date {
  const d = new Date(date)
  const day = d.getDay()
  const diff = d.getDate() - day + (day === 0 ? -6 : 1)
  d.setDate(diff)
  d.setHours(0, 0, 0, 0)
  return d
}

export function getNextMonday(date: Date = new Date()): Date {
  return addDays(getMonday(date), 7)
}

function mondayIndex(jsDay: number): number {
  return (jsDay + 6) % 7
}

export function isDayPastThisWeek(day: DayOfWeek, today: Date = new Date()): boolean {
  const dayIdx = mondayIndex(WEEK_DAYS.indexOf(day))
  const todayIdx = mondayIndex(today.getDay())
  return dayIdx < todayIdx
}

export function resolveWeekStart(
  selectedDays: DayOfWeek[],
  today: Date = new Date(),
  forceNextWeek = false
): Date {
  if (forceNextWeek) return getNextMonday(today)
  const hasTrainableDayThisWeek = selectedDays.some((d) => !isDayPastThisWeek(d, today))
  return hasTrainableDayThisWeek || selectedDays.length === 0
    ? getMonday(today)
    : getNextMonday(today)
}
