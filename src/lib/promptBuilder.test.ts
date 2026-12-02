import { describe, expect, it } from 'vitest'
import { buildWeekPlanPrompt } from './promptBuilder'
import { DEFAULT_PROFILE } from './profileData'
import type { LoggedSession, UserProfile } from '../types'
import { goalFromLegacyProfile } from './goalProfile'
import { LEGACY_GOAL_PATCHES } from './legacyGoalProfiles.testdata'

const monday = new Date('2026-10-05T00:00:00')

function prompt(profile: UserProfile, logged: LoggedSession[] = []) {
  return buildWeekPlanPrompt(['Mon', 'Thu'], '', 45, undefined, monday, profile, logged, monday)
}

function tagJson(p: string, tag: string): Record<string, unknown> {
  return JSON.parse(p.split(`<${tag}>`)[1].split(`</${tag}>`)[0])
}

describe('buildWeekPlanPrompt', () => {
  it('follows the coach brief: role, constraints, output, then the data in tags', () => {
    const p = prompt(DEFAULT_PROFILE)
    expect(p).toMatch(/^You are Clawde, an evidence-based personal fitness coach\./)
    const order = ['# This week', '# Output', '<user_profile>', '<recent_training_history>'].map((h) => p.indexOf(h))
    expect(order.every((i) => i >= 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })

  it('asks for the JSON alone, with no summary to write', () => {
    const p = prompt(DEFAULT_PROFILE)
    expect(p).toMatch(/Return only JSON conforming to this schema/)
    expect(p).not.toMatch(/summary/i)
  })

  it('names each training date and leaves the other days for rest', () => {
    const p = prompt(DEFAULT_PROFILE)
    expect(p).toMatch(/- Mon → `2026-10-05`\n- Thu → `2026-10-08`/)
    expect(p).toMatch(/other days are rest/)
    expect(p).toMatch(/about 45 min/)
  })

  it('never asks for cardio workouts, intervals or pace zones', () => {
    const base = goalFromLegacyProfile(DEFAULT_PROFILE)
    const goal = { ...base, starting: { ...base.starting, recentResult: { meters: 5000, seconds: 1470 } } }
    const p = prompt({ ...DEFAULT_PROFILE, goal })
    expect(p).not.toMatch(/WorkoutItem|PlannedInterval|Runs with|Pace zones|VDOT/)
    expect(p).toMatch(/exercises: PlannedExercise\[\]/)
  })

  it('gives an athlete who picked Other their age, height and weight but no gender', () => {
    const other = tagJson(prompt({ ...DEFAULT_PROFILE, sex: 'other', birthDate: '1990-06-01', heightCm: 175, weightKg: 80 }), 'user_profile')
    expect(other).toMatchObject({ age: expect.any(Number), heightCm: 175, weightKg: 80 })
    expect(other).not.toHaveProperty('sex')
    expect(tagJson(prompt({ ...DEFAULT_PROFILE, sex: 'female', birthDate: '1990-06-01' }), 'user_profile')).toMatchObject({ sex: 'female', age: expect.any(Number) })
  })

  it('embeds the logged sets as the training history', () => {
    const logged: LoggedSession = {
      id: 'l1', plannedSessionId: 'p', weekPlanId: 'w', date: '2026-10-01', type: 'weights', title: 'Upper',
      focus: 'Chest', startedAt: '2026-10-01T08:00:00', completedAt: '2026-10-01T09:00:00', status: 'complete',
      loggedExercises: [{ plannedExerciseId: 'e', name: 'Barbell Bench Press', sets: [{ setIndex: 0, targetReps: '10', actualReps: 10, weightKg: 60, completed: true, skipped: false }] }],
    }
    const h = tagJson(prompt(DEFAULT_PROFILE, [logged]), 'recent_training_history')
    expect(h.sessions).toEqual([{ date: '2026-10-01', title: 'Upper', exercises: [{ name: 'Barbell Bench Press', target: '10', sets: [{ kg: 60, reps: 10 }] }] }])
  })
})

describe('the block in the profile', () => {
  it('gives this week of the block, its phase and the deload flag', () => {
    const profile = { ...DEFAULT_PROFILE, ...LEGACY_GOAL_PATCHES.halfMarathoner } as UserProfile
    const p = buildWeekPlanPrompt(['Mon'], '', 60, undefined, new Date('2026-11-16T00:00:00'), profile, [], monday)
    const u = tagJson(p, 'user_profile')
    expect(u.block).toEqual({ week: 8, of: 24, phase: 'Base', deload: true })
    expect(u.event).toBe('Half marathon on 2027-03-14 (17 weeks away)')
  })
})

describe('load prescription in the prompt', () => {
  it('asks Claude for weights unless the strength engine owns them', () => {
    expect(prompt(DEFAULT_PROFILE)).toContain('suggestedWeightKg')
    const p = buildWeekPlanPrompt(['Mon', 'Thu'], '', 45, undefined, monday, DEFAULT_PROFILE, [], monday, { loads: false })
    expect(p).not.toContain('suggestedWeightKg')
    expect(p).not.toMatch(/weights where supported/)
  })
})
