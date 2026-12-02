import { describe, expect, it } from 'vitest'
import { buildConvertPlanPrompt, buildWeekPlanPrompt, promptScope } from './promptBuilder'
import { LEGACY_GOAL_PATCHES as athletes } from './legacyGoalProfiles.testdata'
import { DEFAULT_PROFILE } from './profileData'
import { profileFromBasics } from './basicOnboarding'
import type { UserProfile } from '../types'

const monday = new Date('2026-10-05T00:00:00')

function promptFor(patch: Partial<UserProfile>, extra: Partial<UserProfile> = {}): string {
  const profile = { ...DEFAULT_PROFILE, dietaryNotes: [], onboarded: true, ...patch, ...extra } as UserProfile
  return buildWeekPlanPrompt(['Mon', 'Wed', 'Fri'], '', 60, undefined, monday, profile, [], monday)
}

function profileJson(p: string): Record<string, unknown> {
  return JSON.parse(p.split('<user_profile>')[1].split('</user_profile>')[0])
}

const gymLifter = promptFor(athletes.gymLifter)
const runnerNoStrength = promptFor(athletes.runnerNoStrength)
const homeBodyweight = promptFor(athletes.homeBodyweight)
const homeWeights = promptFor(athletes.homeWeights)
const rugby = promptFor(athletes.rugby)

describe('the plan prompt is tailored to the athlete', () => {
  it('never mentions cardio to someone who only goes to the gym', () => {
    for (const word of [/run mode/i, /pace zone/i, /WorkoutItem/, /strides/i, /workout\?:/, /\bruns?\b/i]) {
      expect(gymLifter).not.toMatch(word)
    }
    expect(gymLifter).toMatch(/Every session is `type: "weights"`; never cardio/)
    expect(gymLifter).not.toMatch(/active-recovery/)
    expect(profileJson(gymLifter).equipment).toBe('full gym')
  })

  it('is weights-first: even a runner gets lifting and never a cardio session', () => {
    expect(runnerNoStrength).not.toMatch(/type: "cardio"|WorkoutItem|Runs with:|Pace zones/)
    expect(runnerNoStrength).toMatch(/PlannedExercise/)
  })

  it('holds home athletes to their equipment', () => {
    expect(profileJson(homeBodyweight).equipment).toMatch(/^bodyweight only/)
    expect(profileJson(homeWeights).equipment).toMatch(/^home: dumbbells/)
    expect(gymLifter).toMatch(/Use only the equipment in the profile/)
  })

  it('carries a sport athlete’s fixed days and wants', () => {
    expect(profileJson(rugby).sport).toMatchObject({ name: 'Rugby' })
  })

  it('states each niggle once, with its status, and says nothing about injuries without one', () => {
    for (const p of [gymLifter, runnerNoStrength, homeBodyweight, rugby]) {
      expect(p).not.toMatch(/niggle|injur|safety|medical|prehab/i)
    }
    const goal = athletes.kneeLifter.goal
    const p = promptFor(athletes.kneeLifter, { goal: { ...goal, health: { ...goal.health, injuryStatus: { 'Left knee aches on stairs': 'worse' } } } })
    expect(p.match(/Left knee aches on stairs/g)).toHaveLength(1)
    expect(profileJson(p).injuries).toEqual(['Left knee aches on stairs (worse this week)'])
    expect(p).toMatch(/change only the exercises that aggravate one/)
    expect(p).toMatch(/No rehab moves or medical advice/)
  })

  it('keeps an uncleared medical flag to moderate work with no maximal efforts', () => {
    const goal = athletes.gymLifter.goal!
    const p = promptFor(athletes.gymLifter, { goal: { ...goal, health: { ...goal.health, conservative: true } } })
    expect(p).toMatch(/moderate intensity only, no maximal efforts/)
    expect(profileJson(p).medicalFlag).toBe('not yet cleared by a GP or physio')
    expect(gymLifter).not.toMatch(/maximal efforts/)
  })

  it('offers mobility sessions only to athletes who asked for them', () => {
    const mobile = promptFor(athletes.gymLifter, { program: { ...athletes.gymLifter.program!, exerciseTypes: ['weights', 'mobility'] } })
    expect(mobile).toMatch(/`type: "weights"`, or `"active-recovery"` for mobility; never cardio/)
    expect(gymLifter).not.toMatch(/mobility/)
  })

  it('keeps weights and mobility (never cardio) for profiles that predate onboarding', () => {
    const s = promptScope({ ...DEFAULT_PROFILE, program: { ...DEFAULT_PROFILE.program!, exerciseTypes: [] } })
    expect(s.sessionTypes).toEqual(['weights', 'active-recovery'])
  })

  it('uses the coaching style the athlete picked', () => {
    const p = promptFor(athletes.gymLifter, { program: { ...athletes.gymLifter.program!, coachingStyle: 'intense' } })
    expect(profileJson(p).coachingStyle).toBe('intense')
  })
})

describe('the plan prompt matches the current app', () => {
  it('has no Run Mode or LAP button in the convert prompt, since cardio is logged by hand', () => {
    const p = buildConvertPlanPrompt('Mon: 5 km easy', ['Mon'], monday, { ...DEFAULT_PROFILE, ...athletes.gymLifter } as UserProfile)
    expect(p).not.toMatch(/Run Mode|press LAP/)
    expect(p).toMatch(/log(ged)? .*by hand/)
  })
})

describe('the plan prompt carries only what Claude cannot infer', () => {
  const newLifter = { ...DEFAULT_PROFILE, ...profileFromBasics({
    name: 'Sam', sex: 'female', age: 34, heightCm: 168, weightKg: 62, pushUps: '6-15', activity: '1-2x',
    where: ['gym'], injuries: '', medical: false, cleared: false, notes: 'Want a bigger deadlift',
  }, monday), dietaryNotes: ['Vegan'] } as UserProfile
  const p = buildWeekPlanPrompt(['Mon', 'Wed', 'Fri'], '', 60, undefined, monday, newLifter, [], monday)

  it('gives the starting point and asks for effort targets instead of invented weights', () => {
    expect(profileJson(p)).toMatchObject({
      goal: 'Get stronger and build a balanced physique', sex: 'female', age: 34, heightCm: 168, weightKg: 62,
      pushUpsInOneGo: '6–15', notes: 'Want a bigger deadlift',
    })
    expect(p).toMatch(/Where performance data is unavailable, prescribe effort targets \(rpe\) rather than inventing weights/)
    expect(p).not.toMatch(/estimate starting loads/)
  })

  it('states height and weight only when the athlete gave them', () => {
    const unknown = profileJson(buildWeekPlanPrompt(['Mon'], '', 60, undefined, monday, { ...newLifter, heightCm: 0, weightKg: 0 }, [], monday))
    expect(unknown).not.toHaveProperty('heightCm')
    expect(unknown).not.toHaveProperty('weightKg')
  })

  it('leaves out the name, diet, raw preferences and repeats', () => {
    expect(p).not.toMatch(/Sam|Vegan|dietary|get-strong|look-great/)
    expect(p.match(/Get stronger and build a balanced physique/g)).toHaveLength(1)
  })

  it('leaves out the rules a coach already knows', () => {
    expect(p).not.toMatch(/superset|deload \(|RPE 7–9|bike or rower|ramp-up sets .* 50%/i)
  })

  it('keeps the week prompt under 3,500 characters for a new athlete', () => {
    expect(p.length).toBeLessThan(3500)
  })
})
