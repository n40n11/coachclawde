import { describe, expect, it } from 'vitest'
import { musclePrefs, withMusclePrefs } from './musclePrefs'
import { DEFAULT_PROFILE } from './profileData'
import { profileFromBasics } from './basicOnboarding'
import type { UserProfile } from '../types'

const profile = (patch: Partial<UserProfile> = {}): UserProfile => ({ ...DEFAULT_PROFILE, ...patch })

describe('muscle profile preferences', () => {
  it('defaults to typical recovery and no baseline reset', () => {
    expect(musclePrefs(profile())).toMatchObject({ recoverySpeed: 'typical', baselineFrom: undefined })
  })

  it('starts on the body model matching the profile until one is picked', () => {
    expect(musclePrefs(profile({ sex: 'female' })).model).toBe('female')
    expect(musclePrefs(profile({ sex: 'other' })).model).toBe('male')
    const picked = profile({ sex: 'female', program: { ...DEFAULT_PROFILE.program!, muscleProfile: { model: 'male' } } })
    expect(musclePrefs(picked).model).toBe('male')
  })

  it('saves a change alongside the program settings it lives with', () => {
    const p = profile()
    const patch = withMusclePrefs(p, { recoverySpeed: 'slower' })
    expect(patch.program).toEqual({ ...p.program, muscleProfile: { recoverySpeed: 'slower' } })
    const next = withMusclePrefs({ ...p, ...patch }, { model: 'female' })
    expect(next.program!.muscleProfile).toEqual({ recoverySpeed: 'slower', model: 'female' })
  })

  it('keeps the settings when the onboarding basics are edited again', () => {
    const before = profile({ onboarded: true, program: { ...DEFAULT_PROFILE.program!, muscleProfile: { model: 'female', recoverySpeed: 'faster' } } })
    const after = profileFromBasics({
      name: 'A', goal: 'all-round', sex: 'female', age: 30, heightCm: 170, weightKg: 65, pushUps: '6-15',
      activity: '3x+', where: ['gym'], injuries: '', medical: false, cleared: false, notes: '',
    }, new Date('2026-06-01T12:00:00Z'), before)
    expect(after.program?.muscleProfile).toEqual({ model: 'female', recoverySpeed: 'faster' })
  })
})
