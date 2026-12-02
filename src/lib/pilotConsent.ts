import type { UserProfile } from '../types'

export function needsPilotConsent(profile: Pick<UserProfile, 'pilotParticipantId'>, accounts: boolean): boolean {
  return accounts && !profile.pilotParticipantId
}
