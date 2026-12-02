import type { ProgramFacility, UserProfile } from '../types'

export interface TrainingSetup {
  facilities: ProgramFacility[]
  daysPerWeek: number
  sessionMinutes: number
}

export function trainingSetup(profile: UserProfile): TrainingSetup {
  const c = profile.goal?.constraints
  return {
    facilities: profile.program?.facilities ?? c?.facilities ?? [],
    daysPerWeek: profile.program?.daysPerWeek ?? c?.daysPerWeek ?? 3,
    sessionMinutes: c?.sessionMinutes ?? 60,
  }
}

export function withTrainingSetup(profile: UserProfile, patch: Partial<TrainingSetup>): Partial<UserProfile> {
  const next = { ...trainingSetup(profile), ...patch }
  const out: Partial<UserProfile> = {}
  if (profile.program) out.program = { ...profile.program, facilities: next.facilities, daysPerWeek: next.daysPerWeek }
  if (profile.goal) out.goal = { ...profile.goal, constraints: { ...profile.goal.constraints, ...next } }
  return out
}
