import { describe, expect, it } from 'vitest'
import { profileToRow, rowToProfile } from './supabaseSync'
import { DEFAULT_PROFILE } from './profileData'
import type { UserProfile } from '../types'

describe('profile rows', () => {
  it('keeps an athlete who picked Other as other through a save and a pull back', () => {
    const profile: UserProfile = { ...DEFAULT_PROFILE, sex: 'other', updatedAt: '2026-11-27T10:00:00.000Z' }
    expect(rowToProfile(profileToRow('u1', profile)).sex).toBe('other')
  })

  it('keeps a pilot participant id through a save and a pull back', () => {
    const profile: UserProfile = { ...DEFAULT_PROFILE, pilotParticipantId: 'b6f1c1de-0000-4000-8000-000000000001', updatedAt: '2026-12-02T10:00:00.000Z' }
    expect(rowToProfile(profileToRow('u1', profile)).pilotParticipantId).toBe('b6f1c1de-0000-4000-8000-000000000001')
  })

  it('saves an athlete who left the pilot with no participant id, so other devices stop recording', () => {
    const profile: UserProfile = { ...DEFAULT_PROFILE, pilotParticipantId: undefined, updatedAt: '2026-12-02T10:00:00.000Z' }
    expect(profileToRow('u1', profile)).toMatchObject({ pilot_participant_id: null })
  })
})
