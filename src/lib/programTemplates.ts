import type { DayOfWeek, LoggedSession, PlannedExercise, PlannedSet, PlannedSession, RoutineItem, UserProfile, WeekPlan } from '../types'
import { PROGRAM_FIT, STARTING_RESERVE_REPS, TRAINING_MAX_LOOKBACK_DAYS, TRAINING_MAX_PCT, WARMUP_RAMP } from './coachingConfig'
import { basicsFromProfile, chosenGoals, type ActivityLevel, type GoalChoice } from './basicOnboarding'
import { ageFromBirthDate } from './dateUtils'
import { liftKey } from './prComputations'
import { PROGRAM_LIBRARY, programById, type ProgramFocus, type ProgramKit, type ProgramTemplate, type TemplateExercise } from './programLibrary'
import { trainingSetup } from './trainingSetup'
import { WEEK_DAYS_MON, addDays, toLocalISODate } from './weekUtils'

export interface ProgramFit {
  program: ProgramTemplate
  score: number
  reasons: string[]
  available: boolean
}

export interface ProgramWeekOptions {
  days: DayOfWeek[]
  weekStart: Date
  profile: UserProfile
  plans: WeekPlan[]
  logs: LoggedSession[]
  now?: Date
}

const ACTIVITY_ORDER: ActivityLevel[] = ['sitting', 'light', '1-2x', '3x+']
const LEVEL_ACTIVITY = { beginner: 'light', returning: '1-2x', intermediate: '3x+', advanced: '3x+' } as const
const ACTIVITY_REASON: Record<ActivityLevel, string> = {
  sitting: 'Made for people starting out or coming back',
  light: 'Made for people starting out or coming back',
  '1-2x': 'Suits someone training once or twice a week',
  '3x+': 'Suits someone already training 3+ times a week',
}

function athleteKits(profile: UserProfile): ProgramKit[] {
  const f = trainingSetup(profile).facilities
  if (!f.length || f.includes('full-gym')) return ['barbell', 'dumbbells', 'bodyweight']
  return [...(f.includes('weights-at-home') ? ['dumbbells' as const] : []), 'bodyweight']
}

function activityOf(profile: UserProfile): ActivityLevel {
  return profile.goal?.starting.activity ?? LEVEL_ACTIVITY[profile.experienceLevel ?? 'returning']
}

const GOAL_FOCUS: Partial<Record<GoalChoice, [ProgramFocus, string]>> = {
  strength: ['strength', 'getting stronger'],
  muscle: ['muscle', 'building muscle'],
  'fat-loss': ['muscle', 'keeping muscle while you lose fat'],
  fitness: ['health', 'feeling fitter and healthier'],
}

export function isCareful(profile: UserProfile): boolean {
  return !!profile.goal?.health.conservative
}

export function recommendPrograms(profile: UserProfile, opts: { days?: number; now?: Date } = {}): ProgramFit[] {
  const setup = trainingSetup(profile)
  const days = opts.days || setup.daysPerWeek
  const kits = athleteKits(profile)
  const activity = activityOf(profile)
  const age = ageFromBirthDate(profile.birthDate, opts.now ?? new Date())
  const conservative = isCareful(profile)
  const careful = conservative || (age ?? 0) >= PROGRAM_FIT.carefulAge
  const wants = chosenGoals(basicsFromProfile(profile, opts.now ?? new Date())).map((g) => GOAL_FOCUS[g]).find(Boolean)
  const F = PROGRAM_FIT

  return PROGRAM_LIBRARY
    .map((program) => {
      if (!kits.includes(program.kit)) return { program, score: 0, reasons: [KIT_NEED[program.kit]], available: false }
      let score = 0
      const reasons: string[] = []
      const gap = Math.min(...program.activity.map((a) => Math.abs(ACTIVITY_ORDER.indexOf(a) - ACTIVITY_ORDER.indexOf(activity))))
      if (gap === 0) { score += F.activityMatch; reasons.push(ACTIVITY_REASON[activity]) }
      else score += gap === 1 ? F.activityNear : F.activityFar

      const { ideal, min, max } = program.days
      if (days === ideal) { score += F.daysIdeal; reasons.push(`Fits ${days} days a week`) }
      else if (days >= min && days <= max) { score += F.daysInRange; reasons.push(`Works on ${days} days a week (best on ${ideal})`) }
      else score += F.daysOutOfRange

      if (program.minutes > setup.sessionMinutes + F.tooLongBy) score += F.tooLong
      if (program.maxEffort && careful) score += F.allOutWhenCareful
      if (!program.maxEffort && conservative) reasons.push('No all-out sets while your medical flag is on')
      if (wants && program.focus.includes(wants[0])) { score += F.goalMatch; reasons.unshift(`Built for your goal: ${wants[1]}`) }
      if (program.balanced) { score += F.balanced; reasons.push('Trains every major muscle group') }
      if (program.kit === kits[0]) { score += F.bestKit; reasons.push(KIT_REASON[program.kit]) }
      if (program.olderAdults) {
        if (conservative || (age ?? 0) >= F.olderAdultsMinAge) { score += F.olderAdultsFit; reasons.push('Built and tested for older adults') }
        else if (age != null && age < F.olderAdultsYoungAge) score += F.olderAdultsTooYoung
      }
      return { program, score, reasons, available: true }
    })
    .sort((a, b) => Number(b.available) - Number(a.available) || Number(!!a.program.custom) - Number(!!b.program.custom) || b.score - a.score)
}

const KIT_NEED: Record<ProgramKit, string> = {
  barbell: 'Needs a gym',
  dumbbells: 'Needs dumbbells',
  bodyweight: 'Needs no weights',
}

const KIT_REASON: Record<ProgramKit, string> = {
  barbell: 'Makes full use of a gym',
  dumbbells: 'Needs only dumbbells',
  bodyweight: 'Needs no weights',
}

interface PriorSession { key: string; date: string; week: string }

const ID_RE = /^tpl-([a-z0-9]+)-([a-z0-9]+)-\d+/

function priorSessions(id: string, plans: WeekPlan[], before: string): PriorSession[] {
  return plans
    .filter((p) => p.weekStartDate < before)
    .flatMap((p) => p.sessions.map((s) => ({ m: ID_RE.exec(s.id), date: s.date, week: p.weekStartDate })))
    .filter((x) => x.m?.[1] === id)
    .map((x) => ({ key: x.m![2], date: x.date, week: x.week }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

export function currentProgramId(plans: WeekPlan[]): string | undefined {
  const latest = [...plans].sort((a, b) => b.weekStartDate.localeCompare(a.weekStartDate))[0]
  const id = latest?.sessions.map((s) => ID_RE.exec(s.id)?.[1]).find(Boolean)
  return id && programById(id) ? id : undefined
}

function parseSets(spec: string): string[] {
  return spec.split(',').flatMap((chunk) => {
    const [n, reps] = chunk.trim().split('x')
    const plain = reps.replace(/\+$/, '')
    return Array.from({ length: Number(n) }, (_, i) => (i === Number(n) - 1 ? reps : plain))
  })
}

const targetOf = (reps: string) => {
  const nums = reps.match(/\d+/g)?.map(Number) ?? []
  return nums.length ? nums[nums.length - 1] : 0
}
const floor25 = (kg: number) => Math.floor(kg / 2.5 + 1e-9) * 2.5
const round25 = (kg: number) => Math.round(kg / 2.5) * 2.5
const byNewest = (a: LoggedSession, b: LoggedSession) => (b.completedAt || b.date).localeCompare(a.completedAt || a.date)

function nextWeight(name: string, firstReps: string, step: number, logs: LoggedSession[]): number | undefined {
  for (const s of [...logs].sort(byNewest)) {
    const ex = s.loggedExercises?.find((e) => liftKey(e.name) === liftKey(name) && e.sets[0]?.targetReps.replace(/\+$/, '') === firstReps)
    if (!ex) continue
    const done = ex.sets.filter((x) => x.completed && !x.skipped && (x.weightKg ?? 0) > 0)
    if (!done.length) continue
    const top = Math.max(...done.map((x) => x.weightKg!))
    const hit = ex.sets.every((x) => x.completed && !x.skipped && (x.actualReps ?? 0) >= targetOf(x.targetReps))
    return hit ? top + step : top
  }
  return undefined
}

function bestE1rm(name: string, logs: LoggedSession[], now: Date): number {
  const cutoff = toLocalISODate(addDays(now, -TRAINING_MAX_LOOKBACK_DAYS))
  let best = 0
  for (const s of logs) {
    if (s.date < cutoff) continue
    for (const e of s.loggedExercises ?? []) {
      if (liftKey(e.name) !== liftKey(name)) continue
      for (const x of e.sets) {
        if (!x.completed || !x.weightKg || !x.actualReps) continue
        best = Math.max(best, x.weightKg * (1 + Math.min(x.actualReps, 10) / 30))
      }
    }
  }
  return best
}

function trainingMax(name: string, logs: LoggedSession[], now: Date): number | undefined {
  const best = bestE1rm(name, logs, now)
  return best ? floor25(best * TRAINING_MAX_PCT) : undefined
}

function startingWeight(name: string, reps: string, logs: LoggedSession[], now: Date): number | undefined {
  const best = bestE1rm(name, logs, now)
  const kg = floor25(best / (1 + (targetOf(reps) + STARTING_RESERVE_REPS) / 30))
  return kg > 0 ? kg : undefined
}

const WAVE: [string, number][][] = [
  [['5', 65], ['5', 75], ['5+', 85]],
  [['3', 70], ['3', 80], ['3+', 90]],
  [['5', 75], ['3', 85], ['1+', 95]],
]

interface Ctx { careful: boolean; logs: LoggedSession[]; now: Date; waveWeek: number }

function plannedSets(e: TemplateExercise, ctx: Ctx): PlannedSet[] {
  if (e.wave) {
    const top = WAVE[ctx.waveWeek]
    const tm = trainingMax(e.name, ctx.logs, ctx.now)
    const rows: [string, number][] = [...top, ...Array.from({ length: 5 }, () => ['5', top[0][1]] as [string, number])]
    return rows.map(([reps, pct]) => ({ reps, restSeconds: e.rest, ...(tm ? { suggestedWeightKg: floor25((tm * pct) / 100) } : {}) }))
  }
  const hold = /^(\d+)x(\d+)s$/.exec(e.sets)
  if (hold) return Array.from({ length: Number(hold[1]) }, () => ({ reps: '', restSeconds: e.rest, durationSeconds: Number(hold[2]) }))
  const reps = parseSets(e.sets)
  const kg = e.step != null ? nextWeight(e.name, reps[0], e.step, ctx.logs) ?? startingWeight(e.name, reps[0], ctx.logs, ctx.now) : undefined
  return reps.map((r) => ({ reps: r, ...(e.rpe ? { rpe: e.rpe } : {}), restSeconds: e.rest, ...(kg ? { suggestedWeightKg: kg } : {}) }))
}

function plannedExercise(e: TemplateExercise, id: string, ctx: Ctx): PlannedExercise {
  let sets = plannedSets(e, ctx)
  const allOut = sets.some((s) => s.reps.endsWith('+'))
  if (ctx.careful) sets = sets.map((s) => ({ ...s, reps: s.reps.replace(/\+$/, ''), ...(s.durationSeconds ? {} : { rpe: 7 }) }))
  const notes = [
    ctx.careful && allOut ? 'Fixed reps, no all-out last set, while your medical flag is uncleared.' : e.note,
    e.wave && !sets[0].suggestedWeightKg ? 'Percentages of your training max: work up to a hard set of 3–5 first and take 90% of your estimated best single.' : '',
  ].filter(Boolean)
  return { id, name: e.name, sets, ...(notes.length ? { coachNotes: notes.join(' ') } : {}) }
}

function rampFor(ex: PlannedExercise | undefined, kit: ProgramKit): RoutineItem | null {
  if (!ex || kit === 'bodyweight' || ex.sets[0].durationSeconds) return null
  const kg = ex.sets[0].suggestedWeightKg
  if (kit === 'dumbbells' || /dumbbell/i.test(ex.name)) {
    return { name: ex.name, prescription: kg ? `10 × ${round25(kg / 2)}kg` : '10 × a light pair', notes: 'One easy set to groove the movement' }
  }
  const steps = kg ? WARMUP_RAMP.map(([r, f]) => [r, round25(kg * f)] as const).filter(([, w]) => w > 20) : []
  return {
    name: ex.name,
    prescription: kg ? ['10 × empty bar', ...steps.map(([r, w]) => `${r} × ${w}kg`)].join(', ') : '10 × empty bar, then 2–3 sets of 5 building to your first working weight',
    notes: 'Ramp-up sets',
  }
}

function phaseOf(phases: number[], weeksDone: number): number {
  let phase = 0
  let weeks = 0
  for (const len of phases) {
    weeks += len
    if (weeksDone >= weeks) phase++
  }
  return phase
}

export function buildProgramWeek(program: ProgramTemplate, opts: ProgramWeekOptions): WeekPlan {
  const now = opts.now ?? new Date()
  const weekISO = toLocalISODate(opts.weekStart)
  const prior = priorSessions(program.id, opts.plans, weekISO)
  const weeksDone = new Set(prior.map((p) => p.week)).size
  const careful = isCareful(opts.profile)
  const ctx: Ctx = { careful, logs: opts.logs, now, waveWeek: weeksDone % WAVE.length }
  const n = program.workouts.length
  const keys = program.workouts.map((w) => w.key)
  const last = prior.at(-1)
  const phase = program.phases ? phaseOf(program.phases, weeksDone) : -1
  const start = last ? (keys.indexOf(last.key) + 1) % n : 0
  const days = [...opts.days].sort((a, b) => WEEK_DAYS_MON.indexOf(a) - WEEK_DAYS_MON.indexOf(b))

  const sessions: PlannedSession[] = days.map((day, i) => {
    const w = program.workouts[phase >= 0 ? Math.min(phase, n - 1) : (start + i) % n]
    const id = `tpl-${program.id}-${w.key}-${i + 1}`
    const exercises = w.exercises.map((e, j) => plannedExercise(e, `${id}-ex${j + 1}`, ctx))
    const row = program.kit === 'barbell' && w.minutes >= 45 ? [{ name: 'Rowing Machine', prescription: '5 min', notes: 'Easy pace' }] : []
    const ramp = rampFor(exercises[0], program.kit)
    const warmupExercises = [...row, ...w.mobility, ...(ramp ? [ramp] : [])].slice(-4)
    return {
      id,
      date: toLocalISODate(addDays(opts.weekStart, WEEK_DAYS_MON.indexOf(day))),
      dayOfWeek: day,
      type: 'weights',
      title: `${w.emoji} ${w.title}`,
      focus: w.focus,
      estimatedMinutes: w.minutes,
      intensity: careful || !program.maxEffort ? 'moderate' : 'hard',
      warmup: warmupExercises.map((x) => x.name === exercises[0]?.name ? `ramp-up sets on ${x.name}` : x.name.toLowerCase()).join(', ').replace(/^./, (c) => c.toUpperCase()),
      warmupExercises,
      exercises,
    }
  })

  return {
    id: `plan-${weekISO}`,
    weekStartDate: weekISO,
    availableDays: days,
    userNotes: `Following ${program.name}`,
    createdAt: now.toISOString(),
    sessions,
  }
}

function describeSets(sets: PlannedSet[]): string {
  const label = (s: PlannedSet) => (s.durationSeconds ? `${s.durationSeconds}s` : s.reps) + (s.suggestedWeightKg ? ` @ ${s.suggestedWeightKg}kg` : '')
  const groups: [string, number][] = []
  for (const s of sets) {
    const l = label(s)
    if (groups.length && groups[groups.length - 1][0] === l) groups[groups.length - 1][1]++
    else groups.push([l, 1])
  }
  return groups.map(([l, c]) => `${c} × ${l}`).join(', ')
}

export function programBrief(program: ProgramTemplate, week: WeekPlan): string {
  const lines = week.sessions.map((s) => `- ${s.dayOfWeek} — ${s.title}: ${(s.exercises ?? []).map((e) => `${e.name} ${describeSets(e.sets)}`).join('; ')}`)
  return [
    `Follow the program "${program.name}" (${[program.author, program.source].filter(Boolean).join(', ')}) this week. Keep its exercises, sets, reps, order and loads; change only an exercise that provokes a niggle, and say what you changed in its coachNotes.`,
    ...lines,
    `Progression: ${program.progression}`,
  ].join('\n')
}

export type DayFilter = 'any' | '2-3' | '4' | '5-6'

const DAY_BUCKET: Record<Exclude<DayFilter, 'any'>, [number, number]> = { '2-3': [2, 3], '4': [4, 4], '5-6': [5, 6] }

export function filterPrograms(fits: ProgramFit[], f: { kit: ProgramKit | 'all'; days: DayFilter; current?: string }): ProgramFit[] {
  const ordered = [...fits].sort((a, b) => Number(b.program.id === f.current) - Number(a.program.id === f.current))
  return ordered.filter(({ program: p }) => {
    if (f.kit !== 'all' && p.kit !== f.kit) return false
    if (f.days === 'any') return true
    const [lo, hi] = DAY_BUCKET[f.days]
    return p.days.min <= hi && p.days.max >= lo
  })
}

const SPREAD: Record<number, DayOfWeek[]> = {
  1: ['Wed'],
  2: ['Mon', 'Thu'],
  3: ['Mon', 'Wed', 'Fri'],
  4: ['Mon', 'Tue', 'Thu', 'Fri'],
  5: ['Mon', 'Tue', 'Wed', 'Fri', 'Sat'],
  6: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
}

export function suggestedDays(n: number): DayOfWeek[] {
  return SPREAD[n] ?? WEEK_DAYS_MON
}

export function setsLabel(e: TemplateExercise): string {
  if (e.wave) return '5/3/1 wave, then 5 × 5'
  return e.sets.split(',').map((chunk) => chunk.trim().replace('x', ' × ')).join(', ')
}
