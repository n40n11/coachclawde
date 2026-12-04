import { describe, expect, it } from 'vitest'
import { profileFromBasics, type BasicAnswers } from './basicOnboarding'
import { DEFAULT_PROFILE } from './profileData'
import { PROGRAM_LIBRARY, programById } from './programLibrary'
import { buildProgramWeek, currentProgramId, filterPrograms, programBrief, recommendPrograms, setsLabel, suggestedDays } from './programTemplates'
import { scopeSessionIds } from './planIds'
import type { DayOfWeek, LoggedSession, UserProfile, WeekPlan } from '../types'

const now = new Date('2026-12-02T12:00:00')
const monday = new Date('2026-12-07T00:00:00')

const athlete = (b: Partial<BasicAnswers> = {}): UserProfile => ({
  ...DEFAULT_PROFILE,
  ...profileFromBasics({
    name: 'Sam', sex: 'other', age: 30, activity: '1-2x', where: ['gym'],
    injuries: '', medical: false, cleared: false, notes: '', ...b,
  }, now),
}) as UserProfile

const top = (p: UserProfile, days?: number) => recommendPrograms(p, { days, now })[0].program.id

const program = (id: string) => programById(id)!

const log = (date: string, name: string, sets: [number, number, string][]): LoggedSession => ({
  id: `log-${date}-${name}`, plannedSessionId: 'x', weekPlanId: 'p', date, type: 'weights', title: '', focus: '',
  startedAt: `${date}T10:00:00`, completedAt: `${date}T11:00:00`, status: 'complete',
  loggedExercises: [{
    plannedExerciseId: 'e', name,
    sets: sets.map(([weightKg, actualReps, targetReps], setIndex) => ({ setIndex, targetReps, actualReps, weightKg, completed: true, skipped: false })),
  }],
})

const week = (id: string, opts: { days?: DayOfWeek[]; profile?: UserProfile; plans?: WeekPlan[]; logs?: LoggedSession[]; start?: Date } = {}) =>
  buildProgramWeek(program(id), {
    days: opts.days ?? ['Mon', 'Wed', 'Fri'],
    weekStart: opts.start ?? monday,
    profile: opts.profile ?? athlete(),
    plans: opts.plans ?? [],
    logs: opts.logs ?? [],
    now,
  })

const exercise = (plan: WeekPlan, name: string) =>
  plan.sessions.flatMap((s) => s.exercises ?? []).find((e) => e.name === name)!

describe('recommendPrograms', () => {
  it('recommends the basic beginner routine to someone new to training with a gym', () => {
    expect(top(athlete({ activity: 'sitting' }))).toBe('bbr')
  })

  it('recommends GZCLP to a gym-goer already training once or twice a week', () => {
    expect(top(athlete({ activity: '1-2x' }))).toBe('gzclp')
  })

  it('recommends an upper/lower split for four days and push/pull/legs for six', () => {
    expect(top(athlete({ activity: '3x+' }), 4)).toBe('gbr')
    expect(top(athlete({ activity: '3x+' }), 6)).toBe('ppl')
  })

  it('recommends the dumbbell program at home and the bodyweight routine with no equipment', () => {
    expect(top(athlete({ where: ['home'] }))).toBe('dbstopgap')
    expect(top(athlete({ where: ['bodyweight'] }))).toBe('bwfrr')
  })

  it('lists programs that need missing equipment last, marked unavailable', () => {
    const fits = recommendPrograms(athlete({ where: ['home'] }), { now })
    expect(fits).toHaveLength(PROGRAM_LIBRARY.length)
    const firstGym = fits.findIndex((f) => f.program.kit === 'barbell')
    expect(fits.slice(firstGym).every((f) => f.program.kit === 'barbell' && !f.available)).toBe(true)
    expect(fits.slice(0, firstGym).every((f) => f.available)).toBe(true)
    expect(fits[firstGym].reasons).toEqual(['Needs a gym'])
  })

  it('steers an athlete with an uncleared medical flag away from all-out sets', () => {
    const fits = recommendPrograms(athlete({ medical: true }), { now })
    expect(fits[0].program.maxEffort).toBe(false)
    expect(top(athlete({ medical: true, activity: 'sitting' }))).toBe('growingstronger')
    expect(top(athlete({ medical: true, cleared: true }))).toBe('gzclp')
  })

  it('recommends Growing Stronger to an older beginner, and not to someone under 50', () => {
    expect(top(athlete({ age: 70, activity: 'light', where: ['home'] }))).toBe('growingstronger')
    const young = recommendPrograms(athlete({ age: 30, activity: 'sitting', where: ['bodyweight'] }), { now })
    expect(young[0].program.id).toBe('bwfrr')
  })

  it('uses the days picked in the planner over the profile', () => {
    const p = athlete({ activity: '3x+' })
    expect(p.program?.daysPerWeek).toBe(4)
    expect(top(p)).toBe('gbr')
    expect(top(p, 3)).toBe('wendler531')
  })

  it('leans towards the main goal picked at onboarding', () => {
    expect(top(athlete({ goals: ['muscle'] }))).toBe('fierce5')
    expect(top(athlete({ goals: ['strength'] }))).toBe('gzclp')
    expect(top(athlete({ goals: ['muscle'], activity: '3x+' }), 4)).toBe('gbr')
    expect(top(athlete({ goals: ['strength'], activity: '3x+' }), 4)).toBe('gzclp')
    const [best] = recommendPrograms(athlete({ goals: ['fat-loss'] }), { now })
    expect(best.reasons).toContain('Built for your goal: keeping muscle while you lose fat')
  })

  it('leans towards the first of several goals that a program is built for', () => {
    expect(top(athlete({ goals: ['muscle', 'fitness'] }))).toBe('fierce5')
    expect(top(athlete({ goals: ['strength', 'muscle'] }))).toBe('gzclp')
  })

  it('never picks a custom split over a proven program', () => {
    const variants = [athlete(), athlete({ activity: '3x+', goals: ['muscle'] }), athlete({ activity: '3x+', goals: ['strength'] }), athlete({ goals: ['all-round'], activity: '3x+' })]
    for (const p of variants) {
      const fits = recommendPrograms(p, { now })
      const custom = fits.findIndex((f) => f.program.custom)
      expect(custom).toBeGreaterThan(0)
      expect(fits.slice(custom).filter((f) => f.available).every((f) => f.program.custom)).toBe(true)
    }
  })

  it('explains each recommendation in plain words', () => {
    const [best] = recommendPrograms(athlete({ activity: 'sitting' }), { now })
    expect(best.reasons).toContain('Made for people starting out or coming back')
    expect(best.reasons).toContain('Fits 3 days a week')
  })
})

describe('buildProgramWeek', () => {
  it('puts one session on each chosen day, alternating the workouts', () => {
    const plan = week('bbr')
    expect(plan.weekStartDate).toBe('2026-12-07')
    expect(plan.sessions.map((s) => [s.date, s.dayOfWeek, s.title])).toEqual([
      ['2026-12-07', 'Mon', '🦵 Workout A'],
      ['2026-12-09', 'Wed', '🏋️ Workout B'],
      ['2026-12-11', 'Fri', '🦵 Workout A'],
    ])
    expect(new Set(plan.sessions.map((s) => s.id)).size).toBe(3)
    expect(plan.sessions.every((s) => s.type === 'weights' && s.warmupExercises!.length >= 2)).toBe(true)
  })

  it('carries on the rotation from where last week left off', () => {
    const last = scopeSessionIds(week('bbr', { start: new Date('2026-11-30T00:00:00') }))
    expect(week('bbr', { plans: [last] }).sessions.map((s) => s.title)).toEqual(['🏋️ Workout B', '🦵 Workout A', '🏋️ Workout B'])
  })

  it('adds weight after a session where every rep was hit, and repeats it after a miss', () => {
    const plan = week('bbr', { logs: [
      log('2026-11-30', 'Barbell Squat', [[60, 5, '5'], [60, 5, '5'], [60, 8, '5+']]),
      log('2026-11-30', 'Barbell Bench Press', [[40, 5, '5'], [40, 4, '5'], [40, 4, '5+']]),
    ] })
    expect(exercise(plan, 'Barbell Squat').sets.map((s) => s.suggestedWeightKg)).toEqual([62.5, 62.5, 62.5])
    expect(exercise(plan, 'Barbell Bench Press').sets[0].suggestedWeightKg).toBe(40)
    expect(exercise(plan, 'Deadlift').sets[0].suggestedWeightKg).toBeUndefined()
  })

  it('marks the last set as all-out and keeps the others fixed', () => {
    expect(exercise(week('bbr'), 'Barbell Squat').sets.map((s) => s.reps)).toEqual(['5', '5', '5+'])
    expect(exercise(week('ppl', { days: ['Mon', 'Tue'] }), 'Barbell Bench Press').sets.map((s) => s.reps)).toEqual(['5', '5', '5', '5', '5+'])
  })

  it('matches weights by rep scheme so a volume lift is not given the main lift’s weight', () => {
    const plan = week('gzclp', { days: ['Mon', 'Wed', 'Fri'], logs: [
      log('2026-11-30', 'Barbell Squat', [[100, 3, '3'], [100, 3, '3'], [100, 3, '3'], [100, 3, '3'], [100, 6, '3+']]),
    ] })
    expect(plan.sessions.map((s) => s.title)).toEqual(['🦵 Day 1: Squat', '🙌 Day 2: Overhead Press', '💪 Day 3: Bench Press'])
    expect(plan.sessions[0].exercises![0].sets[0].suggestedWeightKg).toBe(105)
    expect(plan.sessions[2].exercises!.find((e) => e.name === 'Barbell Squat')!.sets[0].suggestedWeightKg).not.toBe(105)
  })

  it('starts a lift logged at other reps from your estimated best, two reps short of failure', () => {
    const plan = week('gzclp', { logs: [log('2026-11-30', 'Barbell Squat', [[100, 6, '6'], [100, 6, '6']])] })
    expect(plan.sessions[0].exercises![0].sets[0].suggestedWeightKg).toBe(102.5)
    expect(plan.sessions[2].exercises!.find((e) => e.name === 'Barbell Squat')!.sets[0].suggestedWeightKg).toBe(85)
    expect(plan.sessions[0].warmupExercises!.at(-1)!.prescription).toMatch(/^10 × empty bar, 8 × \d/)
  })

  it('sets 5/3/1 weights from a training max for this week of the wave', () => {
    const logs = [log('2026-11-20', 'Barbell Squat', [[100, 5, '5']])]
    const first = week('wendler531', { logs })
    const squat = exercise(first, 'Barbell Squat')
    expect(squat.sets.map((s) => [s.reps, s.suggestedWeightKg])).toEqual([
      ['5', 67.5], ['5', 77.5], ['5+', 87.5], ['5', 67.5], ['5', 67.5], ['5', 67.5], ['5', 67.5], ['5', 67.5],
    ])
    const prior = scopeSessionIds(week('wendler531', { start: new Date('2026-11-30T00:00:00'), logs }))
    expect(exercise(week('wendler531', { plans: [prior], logs }), 'Barbell Squat').sets.slice(0, 3).map((s) => s.reps)).toEqual(['3', '3', '3+'])
  })

  it('drops all-out sets and keeps effort moderate while a medical flag is uncleared', () => {
    const plan = week('bbr', { profile: athlete({ medical: true }) })
    const sets = plan.sessions.flatMap((s) => s.exercises ?? []).flatMap((e) => e.sets)
    expect(sets.some((s) => s.reps.endsWith('+'))).toBe(false)
    expect(sets.every((s) => s.rpe === 7)).toBe(true)
    expect(plan.sessions.every((s) => s.intensity !== 'hard')).toBe(true)
  })

  it('ramps up to the first lift in the warm-up, in kg', () => {
    const plan = week('bbr', { logs: [log('2026-11-30', 'Barbell Row', [[60, 5, '5'], [60, 5, '5'], [60, 5, '5+']])] })
    const ramp = plan.sessions[0].warmupExercises!.at(-1)!
    expect(ramp.name).toBe('Barbell Row')
    expect(ramp.prescription).toBe('10 × empty bar, 8 × 30kg, 5 × 42.5kg, 3 × 52.5kg')
  })

  it('gives timed holds a duration and no weight', () => {
    const plank = exercise(week('dbstopgap'), 'Plank')
    expect(plank.sets).toEqual([
      { reps: '', restSeconds: 60, durationSeconds: 30 },
      { reps: '', restSeconds: 60, durationSeconds: 30 },
      { reps: '', restSeconds: 60, durationSeconds: 30 },
    ])
  })

  it('moves Growing Stronger on to its next part after two weeks', () => {
    const w1 = scopeSessionIds(week('growingstronger', { start: new Date('2026-11-23T00:00:00') }))
    const w2 = scopeSessionIds(week('growingstronger', { start: new Date('2026-11-30T00:00:00'), plans: [w1] }))
    expect(w2.sessions[0].title).toBe('🌱 Getting Started')
    expect(week('growingstronger', { plans: [w1, w2] }).sessions.map((s) => s.title)).toEqual(['🪜 Stepping Up', '🪜 Stepping Up', '🪜 Stepping Up'])
  })

  it('starts each session title with its workout’s emoji', () => {
    for (const p of PROGRAM_LIBRARY) {
      for (const w of p.workouts) expect(w.emoji).toMatch(/^\p{Extended_Pictographic}/u)
      const plan = week(p.id, { days: ['Mon'] })
      const w = p.workouts.find((x) => plan.sessions[0].title.endsWith(x.title))!
      expect(plan.sessions[0].title).toBe(`${w.emoji} ${w.title}`)
    }
  })

  it('follows the Bond Split: Upper A, Lower and Upper B', () => {
    const plan = week('bondsplit')
    expect(plan.sessions.map((s) => [s.dayOfWeek, s.title, s.focus])).toEqual([
      ['Mon', '💪 Upper A', 'Chest, back, shoulders, arms'],
      ['Wed', '🦵 Lower', 'Quads, hamstrings, glutes, calves'],
      ['Fri', '🦾 Upper B', 'Chest, back, shoulders, rear delts, arms'],
    ])
    expect(plan.sessions.map((s) => s.exercises!.map((e) => e.name))).toEqual([
      ['Dumbbell Bench Press', 'Lat Pulldown', 'Cable Fly', 'Seated Lateral Raise', 'Standing Lateral Raise', 'Cable Bicep Curl', 'Tricep Pushdown'],
      ['Barbell Squat', 'Romanian Deadlift', 'Kettlebell Split Squat', 'Kettlebell Single-Leg Romanian Deadlift', 'Single-Leg Glute Bridge Hold', 'Calf Raise Isohold'],
      ['Barbell Bench Press', 'Incline Dumbbell Press', 'Pull-Up', 'Cable Fly', 'Seated Lateral Raise', 'Standing Lateral Raise', 'Rear Delt Fly', 'Cable Bicep Curl', 'Tricep Pushdown'],
    ])
    expect(exercise(plan, 'Barbell Squat').sets).toEqual(Array(3).fill({ reps: '2-4', rpe: 7, restSeconds: 180 }))
    expect(exercise(plan, 'Seated Lateral Raise').coachNotes).toMatch(/^Superset with the next exercise/)
    expect(exercise(plan, 'Calf Raise Isohold').sets[0]).toEqual({ reps: '', restSeconds: 45, durationSeconds: 20 })
  })

  it('adds weight once every set reaches the top of its rep range', () => {
    const logs = [log('2026-11-30', 'Dumbbell Bench Press', [[30, 8, '6-8'], [30, 8, '6-8'], [30, 8, '6-8']])]
    expect(exercise(week('bondsplit', { logs }), 'Dumbbell Bench Press').sets[0].suggestedWeightKg).toBe(32)
    const short = [log('2026-11-30', 'Dumbbell Bench Press', [[30, 8, '6-8'], [30, 7, '6-8'], [30, 6, '6-8']])]
    expect(exercise(week('bondsplit', { logs: short }), 'Dumbbell Bench Press').sets[0].suggestedWeightKg).toBe(30)
  })

  it('warms up a dumbbell first lift with a light pair, not an empty bar', () => {
    const logs = [log('2026-11-30', 'Dumbbell Bench Press', [[30, 8, '6-8'], [30, 8, '6-8'], [30, 8, '6-8']])]
    expect(week('bondsplit', { logs }).sessions[0].warmupExercises!.at(-1)).toMatchObject({ name: 'Dumbbell Bench Press', prescription: '10 × 15kg' })
    expect(week('bondsplit').sessions[0].warmupExercises!.at(-1)!.prescription).toBe('10 × a light pair')
  })

  it('builds a valid week from every program in the library', () => {
    for (const p of PROGRAM_LIBRARY) {
      const plan = week(p.id, { days: ['Mon', 'Tue', 'Thu', 'Sat'] })
      expect(plan.sessions).toHaveLength(4)
      for (const s of plan.sessions) {
        expect(s.exercises!.length).toBeGreaterThan(0)
        expect(s.warmupExercises!.length).toBeGreaterThanOrEqual(2)
        expect(s.warmupExercises!.length).toBeLessThanOrEqual(4)
        expect(s.exercises!.every((e) => e.sets.length > 0 && e.sets.every((x) => x.restSeconds > 0))).toBe(true)
      }
    }
  })
})

describe('currentProgramId', () => {
  it('finds the program the newest plan follows', () => {
    const older = scopeSessionIds(week('bbr', { start: new Date('2026-11-23T00:00:00') }))
    const newer = scopeSessionIds(week('gzclp', { start: new Date('2026-11-30T00:00:00') }))
    expect(currentProgramId([newer, older])).toBe('gzclp')
    expect(currentProgramId([])).toBeUndefined()
  })
})

describe('programBrief', () => {
  it('lists each session with its exercises and the progression rule for Claude', () => {
    const brief = programBrief(program('bbr'), week('bbr'))
    expect(brief).toContain('r/Fitness Basic Beginner Routine')
    expect(brief).toContain('Mon — 🦵 Workout A: Barbell Row 2 × 5, 1 × 5+; Barbell Bench Press 2 × 5, 1 × 5+; Barbell Squat 2 × 5, 1 × 5+')
    expect(brief).toContain('Progression: Add 1.25kg')
    expect(brief).toMatch(/change only an exercise that provokes a niggle/)
  })
})

describe('programBrief for a custom split', () => {
  it('leaves out the source link when there is none', () => {
    const brief = programBrief(program('bondsplit'), week('bondsplit'))
    expect(brief).toContain('Follow the program "Bond Split" (Custom split) this week.')
    expect(brief).toContain('Mon — 💪 Upper A: Dumbbell Bench Press 3 × 6-8;')
  })
})

describe('filterPrograms', () => {
  const fits = recommendPrograms(athlete(), { now })

  it('keeps only programs for the chosen equipment', () => {
    expect(filterPrograms(fits, { kit: 'dumbbells', days: 'any' }).map((f) => f.program.id)).toEqual(['dbstopgap'])
    expect(filterPrograms(fits, { kit: 'all', days: 'any' })).toHaveLength(PROGRAM_LIBRARY.length)
  })

  it('keeps programs that can run on the chosen number of days, in ranked order', () => {
    const four = filterPrograms(fits, { kit: 'barbell', days: '4' }).map((f) => f.program.id)
    expect(four).toEqual(expect.arrayContaining(['gzclp', 'gbr', 'phul', 'ppl', 'bbr', 'fierce5']))
    expect(four).not.toContain('wendler531')
    expect(filterPrograms(fits, { kit: 'all', days: '5-6' }).map((f) => f.program.id)).toEqual(['ppl'])
  })

  it('moves the program you are following to the front', () => {
    const ids = filterPrograms(fits, { kit: 'all', days: 'any', current: 'bondsplit' }).map((f) => f.program.id)
    expect(ids[0]).toBe('bondsplit')
    expect(ids.slice(1)).toEqual(fits.map((f) => f.program.id).filter((id) => id !== 'bondsplit'))
    expect(filterPrograms(fits, { kit: 'dumbbells', days: 'any', current: 'bondsplit' }).map((f) => f.program.id)).toEqual(['dbstopgap'])
  })
})

describe('suggestedDays', () => {
  it('spreads sessions through the week with rest days between where it can', () => {
    expect(suggestedDays(2)).toEqual(['Mon', 'Thu'])
    expect(suggestedDays(3)).toEqual(['Mon', 'Wed', 'Fri'])
    expect(suggestedDays(4)).toEqual(['Mon', 'Tue', 'Thu', 'Fri'])
    expect(suggestedDays(6)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])
  })
})

describe('setsLabel', () => {
  it("writes a template's sets the way a lifter reads them", () => {
    const [bench, , , , , lateral] = program('ppl').workouts[1].exercises
    expect(setsLabel(bench)).toBe('4 × 5, 1 × 5+')
    expect(setsLabel(lateral)).toBe('3 × 15-20')
    expect(setsLabel(program('dbstopgap').workouts[0].exercises[3])).toBe('3 × 30s')
    expect(setsLabel(program('wendler531').workouts[0].exercises[0])).toBe('5/3/1 wave, then 5 × 5')
  })
})
