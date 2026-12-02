import { describe, expect, it } from 'vitest'
import { buildConvertPlanPrompt, buildWeekPlanPrompt, promptScope } from './promptBuilder'
import { LEGACY_GOAL_PATCHES as athletes } from './legacyGoalProfiles.testdata'
import { DEFAULT_PROFILE } from './profileData'
import { profileFromBasics } from './basicOnboarding'
import type { UserProfile } from '../types'

const monday = new Date('2026-10-05T00:00:00')

function promptFor(patch: Partial<UserProfile>, extra: Partial<UserProfile> = {}): string {
  const profile = { ...DEFAULT_PROFILE, dietaryNotes: [], onboarded: true, ...patch, ...extra } as UserProfile
  return buildWeekPlanPrompt(['Mon', 'Wed', 'Fri'], '', 60, undefined, monday, profile, [])
}

const gymLifter = promptFor(athletes.gymLifter)
const runnerNoStrength = promptFor(athletes.runnerNoStrength)
const homeBodyweight = promptFor(athletes.homeBodyweight)
const homeWeights = promptFor(athletes.homeWeights)
const rugby = promptFor(athletes.rugby)

describe('the plan prompt is tailored to the athlete', () => {
  it('never mentions cardio to someone who only goes to the gym', () => {
    for (const word of [/cardio/i, /run mode/i, /pace zone/i, /WorkoutItem/, /strides/i, /\bworkout\b/i, /\bruns?\b/i]) {
      expect(gymLifter).not.toMatch(word)
    }
    expect(gymLifter).toMatch(/You are an experienced strength coach/)
    expect(gymLifter).toMatch(/Every session is `type: "weights"`/)
    expect(gymLifter).not.toMatch(/active-recovery/)
    expect(gymLifter).toMatch(/Build the main lifts/)
    expect(gymLifter).toMatch(/full gym/)
    expect(gymLifter).toMatch(/Metric units only\*\* \(weights in kg\)/)
  })

  it('is weights-first: even a runner gets lifting and never a cardio session', () => {
    for (const word of [/Cardio is a structured `workout`/, /type: "cardio"/, /WorkoutItem/, /Runs with:/, /Pace zones/]) {
      expect(runnerNoStrength).not.toMatch(word)
    }
    expect(runnerNoStrength).toMatch(/PlannedExercise/)
    expect(runnerNoStrength).toMatch(/You are an experienced strength coach/)
  })

  it('holds home athletes to their equipment', () => {
    expect(homeBodyweight).toMatch(/Equipment — bodyweight only/)
    expect(homeWeights).toMatch(/Equipment — home only/)
    expect(homeWeights).not.toMatch(/full gym/)
    expect(gymLifter).not.toMatch(/Equipment — home only|bodyweight only/)
  })

  it('shapes strength work by the goal', () => {
    expect(homeBodyweight).toMatch(/Balanced physique/)
    expect(rugby).toMatch(/strength & conditioning coach for Rugby/)
    expect(rugby).toMatch(/Strength for my sport:\*\* Emphasise power/)
  })

  it('numbers the rules it includes without gaps', () => {
    for (const p of [gymLifter, runnerNoStrength, homeBodyweight, rugby]) {
      const nums = [...p.split('## Rules')[1].split('## Output')[0].matchAll(/^(\d+)\. /gm)].map((m) => Number(m[1]))
      expect(nums).toEqual(nums.map((_, i) => i + 1))
    }
  })

  it('states each niggle once, with its status, and says nothing about injuries without one', () => {
    for (const p of [gymLifter, runnerNoStrength, homeBodyweight, rugby]) {
      expect(p).not.toMatch(/niggle|safety|medical|prehab/i)
    }
    const goal = athletes.kneeLifter.goal
    const p = promptFor(athletes.kneeLifter, { goal: { ...goal, health: { ...goal.health, injuryStatus: { 'Left knee aches on stairs': 'worse' } } } })
    expect(p.match(/Left knee aches on stairs/g)).toHaveLength(1)
    expect(p).toMatch(/Niggles to train around:\*\* Left knee aches on stairs \(worse this week\)/)
    expect(p).toMatch(/change only the exercises that provoke one/)
    expect(p).not.toMatch(/safety|assess|prehab/i)
  })

  it('warms up on the kit the session uses, never marching on the spot', () => {
    for (const p of [gymLifter, runnerNoStrength, homeBodyweight, homeWeights, rugby]) {
      expect(p).not.toMatch(/marching/i)
    }
    expect(gymLifter).toMatch(/bike or rower/)
    expect(homeBodyweight).toMatch(/easier version of the first exercise/)
    expect(homeBodyweight).not.toMatch(/bike or rower|Rowing Machine/)
  })

  it('keeps weights and mobility (never cardio) for profiles that predate onboarding', () => {
    const s = promptScope({ ...DEFAULT_PROFILE, program: { ...DEFAULT_PROFILE.program!, exerciseTypes: [] } })
    expect(s.sessionTypes).toEqual(['weights', 'active-recovery'])
  })
})

describe('the plan prompt matches the current app', () => {
  const weekOne = (patch: Partial<UserProfile>) => promptFor(patch, { program: { ...patch.program!, startDate: '2026-10-05' } })

  it('uses the coaching style the athlete picked instead of a "not chosen yet" default', () => {
    const p = promptFor(athletes.gymLifter, { program: { ...athletes.gymLifter.program!, coachingStyle: 'intense' } })
    expect(p).toMatch(/Coaching style:\*\* intense/)
    expect(p).not.toMatch(/not chosen yet/i)
  })

  it('never asks a runner for a benchmark run, walk–run sessions or running-only weeks', () => {
    const runner = weekOne(athletes.runnerNoStrength)
    const beginner = weekOne({ ...athletes.runnerNoStrength, goal: { ...athletes.runnerNoStrength.goal!, pursuit: 'fitness' } })
    for (const p of [runner, beginner]) {
      expect(p).not.toMatch(/benchmark|time trial|pace zones|walk.run|Couch-to-5K|running only/i)
    }
  })

  it('has no Run Mode or LAP button in the convert prompt, since cardio is logged by hand', () => {
    const p = buildConvertPlanPrompt('Mon: 5 km easy', ['Mon'], monday, { ...DEFAULT_PROFILE, ...athletes.gymLifter } as UserProfile)
    expect(p).not.toMatch(/Run Mode|press LAP/)
    expect(p).toMatch(/log(ged)? .*by hand/)
  })
})

describe('the plan prompt is stripped back to what Claude needs', () => {
  const newLifter = { ...DEFAULT_PROFILE, ...profileFromBasics({
    name: 'Sam', sex: 'female', age: 34, heightCm: 168, weightKg: 62, pushUps: '6-15', activity: '1-2x',
    where: ['gym'], injuries: '', medical: false, cleared: false, notes: 'Want a bigger deadlift',
  }, monday), dietaryNotes: ['Vegan'] } as UserProfile
  const p = buildWeekPlanPrompt(['Mon', 'Wed', 'Fri'], '', 60, undefined, monday, newLifter, [])

  it('estimates starting loads from press-ups and body size before any lifts are logged', () => {
    expect(p).toMatch(/female, 34y, 168cm, 62kg/)
    expect(p).toMatch(/6–15 press-ups in one go/)
    expect(p).toMatch(/No lifts logged yet: estimate starting loads from my press-ups, body weight and experience/)
    expect(p).toMatch(/Want a bigger deadlift/)
  })

  it('states height and weight only when the athlete gave them', () => {
    const unknown = buildWeekPlanPrompt(['Mon'], '', 60, undefined, monday, { ...newLifter, heightCm: 0, weightKg: 0 }, [])
    expect(unknown).not.toMatch(/\b0cm|\b0kg|height/)
    expect(unknown).toMatch(/female, 34y/)
  })

  it('leaves out what the plan cannot use or Claude can infer: name, diet, raw preferences and repeats', () => {
    expect(p).not.toMatch(/Sam|Vegan|dietary|Program preferences|Preferred frequency|get-strong|Wants about/)
    expect(p.match(/Get stronger and build a balanced physique/g)).toHaveLength(1)
  })

  it('keeps the week prompt under 6,000 characters for a new athlete', () => {
    expect(p.length).toBeLessThan(6000)
  })
})
