import type { EventKind, InjuryStatus, ProgramFacility, UserProfile } from '../types'
import type { BasicAnswers } from './basicOnboarding'
import { BASE_SHARE, DELOAD_EVERY_WEEKS, TAPER_WEEKS, peakWeeks } from './coachingConfig'
import { getProgramProgress } from './programProgress'
import { EVENT_LABEL, weeksUntil } from './goalFlow'
import { ACTIVITY_LABEL, PUSH_UP_LABEL } from './basicOnboarding'
import { ageFromBirthDate } from './dateUtils'
import { trainingSetup } from './trainingSetup'

export interface Phase {
  name: 'Base' | 'Build' | 'Peak' | 'Taper'
  from: number
  to: number
}

export function phaseSkeleton(totalWeeks: number, eventKind?: EventKind): Phase[] {
  const n = Math.max(1, Math.round(totalWeeks))
  const phases: Phase[] = []
  let w = 1
  const add = (name: Phase['name'], len: number) => {
    if (len <= 0) return
    phases.push({ name, from: w, to: w + len - 1 })
    w += len
  }
  if (eventKind) {
    const taper = Math.min(TAPER_WEEKS[eventKind] ?? 1, Math.max(0, n - 1))
    const peak = Math.min(peakWeeks(n), Math.max(0, n - taper - 1))
    const rest = n - taper - peak
    const base = Math.round(rest * BASE_SHARE)
    add('Base', base)
    add('Build', rest - base)
    add('Peak', peak)
    add('Taper', taper)
  } else {
    const base = Math.max(1, Math.round(n * 0.4))
    add('Base', Math.min(base, n))
    add('Build', n - base)
  }
  return phases
}

export function phaseForWeek(phases: Phase[], week: number): Phase | undefined {
  return phases.find((p) => week >= p.from && week <= p.to) ?? phases[phases.length - 1]
}

export function isDeloadWeek(phases: Phase[], week: number): boolean {
  const p = phaseForWeek(phases, week)
  return !!p && (p.name === 'Base' || p.name === 'Build') && week % DELOAD_EVERY_WEEKS === 0
}

export function describePhases(phases: Phase[]): string {
  return phases.map((p) => `${p.name} (week${p.from === p.to ? ` ${p.from}` : `s ${p.from}–${p.to}`})`).join(' → ')
}

const STATUS_WORDS: Record<InjuryStatus, string> = { active: 'unchanged', improving: 'improving', worse: 'worse this week' }

const LIFTING_WORDS = { none: 'never lifted', 'on-off': 'on and off', 'under-1y': 'under a year', '1y+': 'a year or more' } as const

export function equipmentFor(f: ProgramFacility[]): string | undefined {
  if (!f.length) return undefined
  if (f.includes('full-gym')) return 'full gym'
  if (f.includes('weights-at-home')) return 'home: dumbbells and a mat (more only if the notes say so); no machines, cables or barbell racks'
  return 'bodyweight only: a mat; no weights, machines or bars'
}

function blockFor(profile: UserProfile, weekStart: Date): Record<string, unknown> {
  const progress = getProgramProgress(profile, weekStart)
  const goal = profile.goal
  if (!goal) return { week: progress.rawWeek, of: progress.length }
  if (progress.isComplete) return { week: progress.rawWeek, of: progress.length, phase: 'past the end of the block' }
  const phases = phaseSkeleton(progress.length, goal.pursuit === 'event' ? goal.event?.kind : undefined)
  return {
    week: progress.week,
    of: progress.length,
    phase: phaseForWeek(phases, progress.week)?.name ?? 'Base',
    deload: isDeloadWeek(phases, progress.week),
  }
}

function eventFor(profile: UserProfile, weekStart: Date): string | undefined {
  const ev = profile.goal?.pursuit === 'event' ? profile.goal.event : undefined
  if (!ev) return undefined
  const name = ev.name ?? EVENT_LABEL[ev.kind]
  const cap = name.charAt(0).toUpperCase() + name.slice(1)
  return ev.date ? `${cap} on ${ev.date} (${weeksUntil(ev.date, weekStart)} weeks away)` : `${cap} (no date yet)`
}

export function profileForPrompt(profile: UserProfile, weekStart: Date): Record<string, unknown> {
  const goal = profile.goal
  const s = goal?.starting
  const basic = (goal?.answers as { basic?: BasicAnswers } | undefined)?.basic
  const status = goal?.health.injuryStatus ?? {}
  const notes = basic ? basic.notes.trim().replace(/\s+/g, ' ') : !goal ? profile.fitnessBackground.trim() : ''
  const sport = goal?.sport
  const data: Record<string, unknown> = {
    goal: goal?.statement ?? (profile.goals.join('; ') || undefined),
    event: eventFor(profile, weekStart),
    sport: sport && {
      name: sport.name,
      season: `${sport.season}-season`,
      ...(sport.fixed.length ? { fixedDays: sport.fixed.map((f) => `${f.day} ${f.kind}`) } : {}),
      ...(sport.wants.length ? { wants: sport.wants } : {}),
    },
    sex: profile.sex !== 'other' ? profile.sex : undefined,
    age: ageFromBirthDate(profile.birthDate, weekStart),
    heightCm: profile.heightCm > 0 ? profile.heightCm : undefined,
    weightKg: profile.weightKg > 0 ? +profile.weightKg.toFixed(1) : undefined,
    experience: s?.level ?? profile.experienceLevel,
    currentActivity: s?.activity && ACTIVITY_LABEL[s.activity].toLowerCase(),
    pushUpsInOneGo: s?.pushUps && PUSH_UP_LABEL[s.pushUps],
    lifting: s?.lifting && LIFTING_WORDS[s.lifting],
    runningKmPerWeek: s?.runKmPerWeek && s.runKmPerWeek[1] > 0 ? `${s.runKmPerWeek[0]}–${s.runKmPerWeek[1]}` : undefined,
    trainingHoursPerWeek: s?.trainingHoursPerWeek && `${s.trainingHoursPerWeek[0]}–${s.trainingHoursPerWeek[1]}`,
    bestLifts: goal?.strength?.lifts?.length ? goal.strength.lifts.map((l) => `${l.name} ${l.kg}kg × ${l.reps}`) : undefined,
    equipment: equipmentFor(trainingSetup(profile).facilities),
    coachingStyle: profile.program?.coachingStyle,
    injuries: profile.injuries.length ? profile.injuries.map((i) => (status[i] ? `${i} (${STATUS_WORDS[status[i]]})` : i)) : undefined,
    medicalFlag: goal?.health.conservative ? 'not yet cleared by a GP or physio: moderate intensity only, no maximal efforts' : undefined,
    block: blockFor(profile, weekStart),
    notes: notes || undefined,
  }
  return Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined && v !== ''))
}
