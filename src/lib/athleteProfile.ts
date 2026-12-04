import type { AthleteProfile, AthleteSummary } from './friends'
import type { LoggedSession } from '../types'

export type ProfileAction = 'add' | 'requested' | 'respond' | null

export function countLabel(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

export function mutualLabel(mutual: number): string {
  return mutual > 0 ? `${mutual} mutual` : ''
}

export function markMutualFriends(friends: AthleteSummary[], ownFriends: AthleteSummary[], selfId?: string) {
  const own = new Set(ownFriends.map(friend => friend.id))
  const listed = friends.map(friend => ({ ...friend, mutual: own.has(friend.id), you: friend.id === selfId }))
  return [
    ...listed.filter(friend => friend.you),
    ...listed.filter(friend => !friend.you && friend.mutual),
    ...listed.filter(friend => !friend.you && !friend.mutual),
  ]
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
