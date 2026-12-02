import type { AnatomyModel, MuscleProfilePrefs, RecoverySpeed, UserProfile } from '../types'
import { DEFAULT_PROFILE } from './profileData'

export interface ResolvedMusclePrefs {
  model: AnatomyModel
  recoverySpeed: RecoverySpeed
  baselineFrom: string | undefined
}

export function musclePrefs(profile: UserProfile): ResolvedMusclePrefs {
  const saved = profile.program?.muscleProfile ?? {}
  return {
    model: saved.model ?? (profile.sex === 'female' ? 'female' : 'male'),
    recoverySpeed: saved.recoverySpeed ?? 'typical',
    baselineFrom: saved.baselineFrom,
  }
}

export function withMusclePrefs(profile: UserProfile, patch: MuscleProfilePrefs): Partial<UserProfile> {
  const program = profile.program ?? DEFAULT_PROFILE.program!
  return { program: { ...program, muscleProfile: { ...program.muscleProfile, ...patch } } }
}
