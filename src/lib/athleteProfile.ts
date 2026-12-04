import type { AthleteProfile, AthleteSummary } from './friends'
import type { LoggedSession } from '../types'

export type ProfileAction = 'add' | 'requested' | 'respond' | null

export function countLabel(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

export function friendsLabel(friends: number, mutual: number): string {
  const label = countLabel(friends, 'friend')
  return mutual > 0 ? `${label} · ${mutual} mutual` : label
}

export function splitFriends(friends: AthleteSummary[], ownFriends: AthleteSummary[], selfId?: string) {
  const own = new Set(ownFriends.map(friend => friend.id))
  const listed = friends.filter(friend => friend.id !== selfId)
  return { mutual: listed.filter(friend => own.has(friend.id)), others: listed.filter(friend => !own.has(friend.id)) }
}

export function profileAction(relation: AthleteProfile['relation'] | undefined): ProfileAction {
  if (relation === 'requested') return 'requested'
  if (relation === 'incoming') return 'respond'
  return relation === 'friend' || relation === 'self' ? null : 'add'
}

export function showsActivity(relation: AthleteProfile['relation'] | undefined): boolean {
  return relation === 'friend' || relation === 'self'
}

export function completedWorkoutCount(sessions: Pick<LoggedSession, 'status'>[]): number {
  return sessions.filter(session => session.status === 'complete').length
}
