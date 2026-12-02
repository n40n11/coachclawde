import type { UserProfile } from '../types'

export const DEFAULT_PROFILE: UserProfile = {
  name: 'Athlete',
  sex: 'male',
  heightCm: 175,
  weightKg: 75,
  programWeek: 1,
  injuries: [],
  goals: [],
  fitnessBackground: '',
  gymAccess: true,
  dietaryNotes: [],
  program: {
    goals: ['get-strong', 'look-great'],
    exerciseTypes: ['weights', 'cardio'],
    facilities: ['full-gym'],
    sports: ['Running'],
    coachingStyle: 'balanced',
    lengthWeeks: 12,
  },
  experienceLevel: 'returning',
  onboarded: false,
  updatedAt: new Date().toISOString(),
}
