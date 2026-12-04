import type { AthleteProfile, AthleteSearchResult, AthleteSummary } from './friends'
import type { WorkoutPost } from './workoutFeed'

export const DEMO_ATHLETES: AthleteSearchResult[] = [
  { id: 'demo', name: 'Alex', username: 'alex', relation: 'none' },
  { id: 'demo-sam', name: 'Sam', username: 'sam', relation: 'none' },
]

export function demoAthleteProfile(id: string): AthleteProfile | undefined {
  const athlete = DEMO_ATHLETES.find(row => row.id === id)
  return athlete && { id, name: athlete.name, friend_count: 1, mutual_friend_count: 0, workout_count: id === 'demo' ? 1 : 0, relation: athlete.relation }
}

export function friendCountShown(profile: AthleteProfile, ownFriends: AthleteSummary[] | undefined): number {
  return profile.relation === 'self' && ownFriends ? ownFriends.length : profile.friend_count
}

export const DEMO_POST: WorkoutPost = {
  author_id: 'demo',
  session_id: 'demo-upper-a',
  author_name: 'Alex',
  title: 'Upper A',
  caption: 'Bench felt strong today. We kept each other honest on the last set.',
  duration_seconds: 53 * 60,
  created_at: new Date().toISOString(),
  worked_out_with: '',
  tagged_friends: [{ id: 'demo-sam', name: 'Sam' }],
}
