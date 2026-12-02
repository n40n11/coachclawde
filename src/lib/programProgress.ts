import { differenceInCalendarWeeks, parseISO } from 'date-fns'
import type { ProgramConfig, UserProfile } from '../types'
import { blockLengthWeeks } from './goalFlow'
import { getMonday, toLocalISODate } from './weekUtils'

export const DEFAULT_PROGRAM_LENGTH_WEEKS = 12

export interface ProgramProgress {
  week: number
  rawWeek: number
  length: number
  isComplete: boolean
  percent: number
}

export function getProgramProgress(profile: UserProfile, now: Date = new Date()): ProgramProgress {
  const length = profile.program?.lengthWeeks ?? DEFAULT_PROGRAM_LENGTH_WEEKS
  const startDate = profile.program?.startDate

  const rawWeek = startDate
    ? Math.max(1, differenceInCalendarWeeks(now, parseISO(startDate), { weekStartsOn: 1 }) + 1)
    : Math.max(1, profile.programWeek || 1)

  const cappedWeek = Math.min(rawWeek, length)
  return {
    week: cappedWeek,
    rawWeek,
    length,
    isComplete: rawWeek > length,
    percent: Math.min(100, Math.round((cappedWeek / length) * 100)),
  }
}

export function nextBlockProgram(profile: UserProfile, now: Date = new Date()): ProgramConfig | undefined {
  if (!profile.program) return undefined
  return {
    ...profile.program,
    startDate: toLocalISODate(getMonday(now)),
    lengthWeeks: profile.goal ? blockLengthWeeks(profile.goal, now) : profile.program.lengthWeeks,
  }
}
