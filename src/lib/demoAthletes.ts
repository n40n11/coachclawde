import type { AthleteProfile, AthleteSearchResult, AthleteSummary } from './friends'

export const DEMO_ATHLETES: AthleteSearchResult[] = [
  { id: 'demo', name: 'Alex', username: 'alex', relation: 'none' },
  { id: 'demo-sam', name: 'Sam', username: 'sam', relation: 'none' },
]

export function demoAthleteProfile(id: string): AthleteProfile | undefined {
  const athlete = DEMO_ATHLETES.find(row => row.id === id)
  return athlete && { id, name: athlete.name, friend_count: 1, mutual_friend_count: 0, relation: athlete.relation }
}

export function friendCountShown(profile: AthleteProfile, ownFriends: AthleteSummary[] | undefined): number {
  return profile.relation === 'self' && ownFriends ? ownFriends.length : profile.friend_count
}
