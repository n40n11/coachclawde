import type { ExperienceLevel, GoalProfile, HealthFlag, ProgramFacility, ProgramGoal, PushUpBand, UserProfile } from '../types'
import { blockLengthWeeks } from './goalFlow'
import { getMonday, toLocalISODate } from './weekUtils'


export type ActivityLevel = 'sitting' | 'light' | '1-2x' | '3x+'
export type TrainWhere = 'gym' | 'home' | 'bodyweight'
export type GoalChoice = 'all-round' | 'strength' | 'muscle' | 'fat-loss' | 'fitness'

export interface BasicAnswers {
  name: string
  goals?: GoalChoice[]
  goal?: GoalChoice
  sex?: 'male' | 'female' | 'other'
  age?: number
  heightCm?: number
  weightKg?: number
  pushUps?: PushUpBand
  activity: ActivityLevel
  where: TrainWhere[]
  injuries: string
  medical: boolean
  cleared: boolean
  notes: string
}

export const ACTIVITY_LABEL: Record<ActivityLevel, string> = {
  sitting: 'Mostly sitting',
  light: 'Walking, the odd session',
  '1-2x': 'Training 1–2× a week',
  '3x+': 'Training 3+ times a week',
}

export const WHERE_LABEL: Record<TrainWhere, string> = {
  gym: 'A gym',
  home: 'Home, with weights',
  bodyweight: 'Bodyweight only',
}

export const PUSH_UP_LABEL: Record<PushUpBand, string> = {
  '0': '0',
  '1-5': '1–5',
  '6-15': '6–15',
  '16-30': '16–30',
  '30+': '30+',
}

const LEVEL: Record<ActivityLevel, ExperienceLevel> = { sitting: 'beginner', light: 'beginner', '1-2x': 'returning', '3x+': 'intermediate' }
const DAYS: Record<ActivityLevel, number> = { sitting: 3, light: 3, '1-2x': 3, '3x+': 4 }
const FACILITY: Record<TrainWhere, ProgramFacility> = { gym: 'full-gym', home: 'weights-at-home', bodyweight: 'yoga-mat' }

export const GOAL_LABEL: Record<GoalChoice, string> = {
  'all-round': 'A bit of everything',
  strength: 'Get stronger',
  muscle: 'Build muscle',
  'fat-loss': 'Lose fat',
  fitness: 'Feel fitter and healthier',
}

const GOAL: Record<GoalChoice, { statement: string; goals: ProgramGoal[]; shape: Pick<GoalProfile, 'pursuit' | 'strength' | 'physique'> }> = {
  'all-round': { statement: 'Get stronger and build a balanced physique', goals: ['get-strong', 'look-great'], shape: { pursuit: 'strength', strength: { kind: 'all-round' } } },
  strength: { statement: 'Get stronger', goals: ['get-strong'], shape: { pursuit: 'strength', strength: { kind: 'all-round' } } },
  muscle: { statement: 'Build muscle', goals: ['look-great'], shape: { pursuit: 'physique', physique: { change: 'build-muscle' } } },
  'fat-loss': { statement: 'Lose fat and keep my muscle', goals: ['look-great', 'get-fit'], shape: { pursuit: 'physique', physique: { change: 'lose-fat' } } },
  fitness: { statement: 'Get fitter and healthier', goals: ['get-fit'], shape: { pursuit: 'fitness' } },
}

function goalChoiceOf(goal: GoalProfile | undefined): GoalChoice {
  if (goal?.physique) return goal.physique.change === 'build-muscle' ? 'muscle' : 'fat-loss'
  if (goal?.pursuit === 'physique') return 'muscle'
  if (goal?.pursuit === 'fitness') return 'fitness'
  if (goal?.pursuit === 'strength' && goal.strength?.kind && goal.strength.kind !== 'all-round') return 'strength'
  return 'all-round'
}

const GOAL_ORDER = Object.keys(GOAL_LABEL) as GoalChoice[]

export function toggleGoal(goals: GoalChoice[], v: GoalChoice): GoalChoice[] {
  if (v === 'all-round') return ['all-round']
  const next = goals.includes(v) ? goals.filter((g) => g !== v) : [...goals.filter((g) => g !== 'all-round'), v]
  return next.length ? GOAL_ORDER.filter((g) => next.includes(g)) : ['all-round']
}

export function chosenGoals(a: Pick<BasicAnswers, 'goals' | 'goal'>): GoalChoice[] {
  const picked = a.goals?.length ? a.goals : a.goal ? [a.goal] : []
  const ordered = GOAL_ORDER.filter((g) => picked.includes(g))
  if (!ordered.length || ordered.includes('all-round')) return ['all-round']
  return ordered
}

function joinStatements(parts: string[]): string {
  const lower = parts.map((s, i) => (i ? s[0].toLowerCase() + s.slice(1) : s))
  return lower.length < 2 ? lower.join('') : `${lower.slice(0, -1).join(', ')} and ${lower[lower.length - 1]}`
}

function combineGoals(choices: GoalChoice[]): { statement: string; statements: string[]; goals: ProgramGoal[]; shape: Pick<GoalProfile, 'pursuit' | 'strength' | 'physique'> } {
  const picked = choices.map((c) => GOAL[c])
  const recomp = choices.includes('muscle') && choices.includes('fat-loss')
  const parts = recomp
    ? choices.filter((c) => c !== 'fat-loss').map((c) => (c === 'muscle' ? 'Build muscle and lose fat' : GOAL[c].statement))
    : picked.map((g) => g.statement)
  const lead = picked[0].shape
  const shape = recomp && lead.pursuit === 'physique' ? { pursuit: 'physique' as const, physique: { change: 'recomp' as const } } : lead
  return {
    statement: joinStatements(parts),
    statements: picked.map((g) => g.statement),
    goals: [...new Set(picked.flatMap((g) => g.goals))],
    shape,
  }
}

export function birthDateFromAge(age: number, now: Date): string {
  return `${now.getFullYear() - age}-01-01`
}

export function needsBasicsForm(p: UserProfile): boolean {
  if (!p.onboarded) return true
  return !p.goal || (p.goal.origin === 'legacy' && !p.goal.migrated)
}

export const injuryLines = (text: string) => text.split(/\n+/).map((l) => l.trim()).filter(Boolean)

export function basicsFromProfile(p: UserProfile, now: Date): BasicAnswers {
  const stored = (p.goal?.answers as { basic?: BasicAnswers } | undefined)?.basic
  const body = { heightCm: p.heightCm || undefined, weightKg: p.weightKg || undefined }
  if (stored) {
    const { goal: legacy, ...rest } = stored
    const goals = stored.goals?.length || legacy ? chosenGoals(stored) : [goalChoiceOf(p.goal)]
    return { ...rest, ...body, goals, sex: stored.sex ?? 'other', name: p.name, injuries: p.injuries.join('\n') }
  }
  const born = p.birthDate ? Number(p.birthDate.slice(0, 4)) : undefined
  const f = p.program?.facilities ?? []
  return {
    name: p.name,
    goals: [goalChoiceOf(p.goal)],
    sex: p.sex,
    age: born ? now.getFullYear() - born : undefined,
    ...body,
    pushUps: p.goal?.starting.pushUps,
    activity: p.goal?.starting.activity ?? '1-2x',
    where: [
      ...(f.includes('full-gym') ? ['gym' as const] : []),
      ...(f.includes('weights-at-home') ? ['home' as const] : []),
      ...(f.includes('yoga-mat') ? ['bodyweight' as const] : []),
    ],
    injuries: p.injuries.join('\n'),
    medical: !!p.goal?.health.flags.some((x) => x !== 'injury'),
    cleared: !!p.goal?.health.cleared,
    notes: '',
  }
}

export function profileFromBasics(a: BasicAnswers, now: Date, previous?: UserProfile): Partial<UserProfile> {
  const ts = now.toISOString()
  const injuries = injuryLines(a.injuries)
  const facilities = [...new Set(a.where.map((w) => FACILITY[w]))]
  const flags: HealthFlag[] = [...(injuries.length ? ['injury' as const] : []), ...(a.medical ? ['condition' as const] : [])]
  const prev = previous?.onboarded ? previous : undefined
  const removed = (prev?.injuries ?? []).filter((i) => !injuries.includes(i))
  const pastInjuries = [...new Set([...(prev?.goal?.health.pastInjuries ?? []), ...removed])]

  const choices = chosenGoals(a)
  const picked = combineGoals(choices)
  const goal: GoalProfile = {
    version: 1,
    origin: 'onboarding',
    ...picked.shape,
    statement: picked.statement,
    starting: { level: LEVEL[a.activity], activity: a.activity, ...(a.pushUps ? { pushUps: a.pushUps } : {}) },
    constraints: {
      daysPerWeek: prev?.program?.daysPerWeek ?? DAYS[a.activity],
      sessionMinutes: prev?.goal?.constraints.sessionMinutes ?? 60,
      facilities,
    },
    health: {
      flags,
      ...(a.medical ? { conservative: !a.cleared, ...(a.cleared ? { cleared: true } : {}) } : {}),
      ...(prev?.goal?.health.injuryStatus ? { injuryStatus: prev.goal.health.injuryStatus } : {}),
      ...(pastInjuries.length ? { pastInjuries } : {}),
    },
    deferred: prev?.goal?.deferred.filter((d) => d === 'coaching-tone' || d === 'nutrition') ?? ['coaching-tone'],
    ...(prev?.goal?.askedDeferred ? { askedDeferred: prev.goal.askedDeferred } : {}),
    ...(prev?.goal?.checkInsOff ? { checkInsOff: true } : {}),
    migrated: true,
    answers: { basic: { ...a, goals: choices } },
    createdAt: prev?.goal?.createdAt ?? ts,
    updatedAt: ts,
  }

  const background = [
    `Experience (derived): ${goal.starting.level}.`,
    `Activity now: ${ACTIVITY_LABEL[a.activity].toLowerCase()}.`,
    `Trains: ${a.where.map((w) => WHERE_LABEL[w].toLowerCase()).join(', ') || 'not said'}.`,
    a.notes.trim() ? `In their words: ${a.notes.trim().replace(/\s+/g, ' ')}${/[.!?]$/.test(a.notes.trim()) ? '' : '.'}` : '',
  ].filter(Boolean).join(' ')

  return {
    name: a.name.trim() || prev?.name || 'Athlete',
    ...(a.sex ? { sex: a.sex } : {}),
    heightCm: a.heightCm ?? prev?.heightCm ?? 0,
    weightKg: a.weightKg ?? prev?.weightKg ?? 0,
    birthDate: a.age && a.age > 0 && a.age < 120 ? birthDateFromAge(a.age, now) : prev?.birthDate,
    goal,
    goals: picked.statements,
    experienceLevel: goal.starting.level,
    fitnessBackground: background,
    injuries,
    gymAccess: facilities.includes('full-gym') || facilities.includes('weights-at-home'),
    programWeek: prev?.programWeek ?? 1,
    program: {
      goals: picked.goals,
      exerciseTypes: ['weights'],
      facilities,
      sports: [],
      coachingStyle: prev?.program?.coachingStyle ?? 'balanced',
      lengthWeeks: prev?.program?.lengthWeeks ?? blockLengthWeeks(goal, now),
      startDate: prev?.program?.startDate ?? toLocalISODate(getMonday(now)),
      daysPerWeek: goal.constraints.daysPerWeek,
      ...(prev?.program?.muscleProfile ? { muscleProfile: prev.program.muscleProfile } : {}),
    },
    ...(prev ? {} : { dietaryNotes: [] }),
    onboarded: true,
  }
}
