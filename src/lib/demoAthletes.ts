import type { AthleteProfile, AthleteSearchResult, AthleteSummary } from './friends'
import type { WorkoutPost } from './workoutFeed'

export const DEMO_ATHLETES: AthleteSearchResult[] = [
  { id: 'demo', name: 'Alex', username: 'alex', relation: 'none' },
  { id: 'demo-sam', name: 'Sam', username: 'sam', relation: 'none' },
]

export function demoAthleteProfile(id: string): AthleteProfile | undefined {
  const athlete = DEMO_ATHLETES.find(row => row.id === id)
  return athlete && { id, name: athlete.name, friend_count: 2, mutual_friend_count: 1, workout_count: 1, relation: 'friend' }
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

const DEMO_SAM_POST: WorkoutPost = {
  author_id: 'demo-sam',
  session_id: 'demo-sam-upper-b',
  author_name: 'Sam',
  title: 'Upper B',
  caption: 'New bench PB with Alex spotting.',
  duration_seconds: 48 * 60,
  created_at: new Date(Date.now() - 86_400_000).toISOString(),
  worked_out_with: '',
  tagged_friends: [{ id: 'demo', name: 'Alex' }],
}

export function demoProfilePosts(id: string): WorkoutPost[] {
  return [DEMO_POST, DEMO_SAM_POST].filter(post => post.author_id === id)
}
