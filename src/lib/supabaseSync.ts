import { supabase } from './supabase'
import type { UserProfile, WeekPlan, LoggedSession, ProgramConfig, ExperienceLevel, GoalProfile } from '../types'
import { WORKOUT_POSTS_CHANGED } from './workoutFeed'

export type SyncStatus = 'idle' | 'syncing' | 'success' | 'error'

function client() {
  if (!supabase) throw new Error('Supabase is not configured')
  return supabase
}


export interface ProfileRow {
  name: string
  sex: string
  height_cm: number
  weight_kg: number
  birth_date: string | null
  program_week: number
  injuries: string[]
  goals: string[]
  fitness_background: string
  gym_access: boolean
  dietary_notes: string[]
  program: ProgramConfig | null
  experience_level: ExperienceLevel | null
  onboarded: boolean | null
  goal_profile?: GoalProfile | null
  pilot_participant_id?: string | null
  updated_at: string
}

export function rowToProfile(row: ProfileRow): UserProfile {
  return {
    name: row.name,
    sex: row.sex === 'female' || row.sex === 'other' ? row.sex : 'male',
    heightCm: Number(row.height_cm),
    weightKg: Number(row.weight_kg),
    birthDate: row.birth_date ?? undefined,
    programWeek: row.program_week,
    injuries: row.injuries ?? [],
    goals: row.goals ?? [],
    fitnessBackground: row.fitness_background ?? '',
    gymAccess: row.gym_access,
    dietaryNotes: row.dietary_notes ?? [],
    program: row.program ?? undefined,
    experienceLevel: row.experience_level ?? undefined,
    goal: row.goal_profile ?? undefined,
    onboarded: row.onboarded ?? true,
    pilotParticipantId: row.pilot_participant_id ?? undefined,
    updatedAt: row.updated_at,
  }
}

export function profileToRow(userId: string, profile: UserProfile): ProfileRow & { id: string } {
  return {
    id: userId,
    name: profile.name,
    sex: profile.sex,
    height_cm: profile.heightCm,
    weight_kg: profile.weightKg,
    birth_date: profile.birthDate ?? null,
    program_week: profile.programWeek,
    injuries: profile.injuries,
    goals: profile.goals,
    fitness_background: profile.fitnessBackground,
    gym_access: profile.gymAccess,
    dietary_notes: profile.dietaryNotes,
    program: profile.program ?? null,
    experience_level: profile.experienceLevel ?? null,
    onboarded: profile.onboarded ?? false,
    goal_profile: profile.goal ?? null,
    pilot_participant_id: profile.pilotParticipantId ?? null,
    updated_at: profile.updatedAt,
  }
}

export async function pushProfile(userId: string, profile: UserProfile) {
  const { error } = await client()
    .from('profiles')
    .upsert(profileToRow(userId, profile))
  if (error) throw new Error(`Failed to save profile: ${error.message}`)
}


export async function pushWeekPlans(userId: string, plans: WeekPlan[]) {
  if (plans.length === 0) return
  const rows = plans.map((p) => ({
    user_id: userId,
    id: p.id,
    week_start_date: p.weekStartDate,
    available_days: p.availableDays,
    user_notes: p.userNotes,
    plan: p,
    created_at: p.createdAt,
    updated_at: new Date().toISOString(),
  }))
  const { error } = await client().from('week_plans').upsert(rows, { onConflict: 'user_id,id' })
  if (error) throw new Error(`Failed to save plans: ${error.message}`)
}


function loggedSessionRow(userId: string, s: LoggedSession) {
  return {
    user_id: userId,
    id: s.id,
    week_plan_id: s.weekPlanId,
    date: s.date,
    type: s.type,
    status: s.status,
    session: s,
    updated_at: new Date().toISOString(),
  }
}

export async function pushLoggedSession(userId: string, session: LoggedSession) {
  const { error } = await client()
    .from('logged_sessions')
    .upsert(loggedSessionRow(userId, session), { onConflict: 'user_id,id' })
  if (error) throw new Error(`Failed to save session: ${error.message}`)
  if (session.feedPost) window.dispatchEvent(new Event(WORKOUT_POSTS_CHANGED))
}

export async function deleteLoggedSession(userId: string, sessionId: string) {
  const { error } = await client()
    .from('logged_sessions')
    .delete()
    .eq('user_id', userId)
    .eq('id', sessionId)
  if (error) throw new Error(`Failed to delete session: ${error.message}`)
  window.dispatchEvent(new Event(WORKOUT_POSTS_CHANGED))
}


export async function pullAll(userId: string): Promise<{
  profile: UserProfile | null
  weekPlans: WeekPlan[]
  loggedSessions: LoggedSession[]
}> {
  const c = client()
  const [profileRes, plansRes, sessionsRes] = await Promise.all([
    c.from('profiles').select('*').eq('id', userId).maybeSingle(),
    c.from('week_plans').select('plan').eq('user_id', userId),
    c.from('logged_sessions').select('session').eq('user_id', userId),
  ])
  if (profileRes.error) throw new Error(profileRes.error.message)
  if (plansRes.error) throw new Error(plansRes.error.message)
  if (sessionsRes.error) throw new Error(sessionsRes.error.message)

  return {
    profile: profileRes.data ? rowToProfile(profileRes.data as ProfileRow) : null,
    weekPlans: (plansRes.data ?? []).map((r) => r.plan as WeekPlan),
    loggedSessions: (sessionsRes.data ?? []).map((r) => r.session as LoggedSession),
  }
}
