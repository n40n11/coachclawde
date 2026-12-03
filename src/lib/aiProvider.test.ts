import { describe, expect, it } from 'vitest'
import { AI_PROVIDERS, AI_PROVIDER_IDS, aiProviderOf, withAiProvider } from './aiProvider'
import { DEFAULT_PROFILE } from './profileData'
import type { UserProfile } from '../types'

describe('AI provider preference', () => {
  it('reads Claude for an existing account that never chose', () => {
    const existing: UserProfile = { ...DEFAULT_PROFILE, program: { ...DEFAULT_PROFILE.program!, aiProvider: undefined } }
    expect(aiProviderOf(existing)).toBe('claude')
  })

  it('reads Claude for an account with no program saved yet', () => {
    expect(aiProviderOf({ program: undefined })).toBe('claude')
    expect(aiProviderOf(null)).toBe('claude')
  })

  it('reads Claude when the saved value is one this build does not know', () => {
    const odd = { program: { ...DEFAULT_PROFILE.program!, aiProvider: 'gemini' } } as unknown as UserProfile
    expect(aiProviderOf(odd)).toBe('claude')
  })

  it('saves the choice in the synced program settings without touching the rest', () => {
    const profile: UserProfile = { ...DEFAULT_PROFILE, program: { ...DEFAULT_PROFILE.program!, lengthWeeks: 8, muscleProfile: { model: 'female' } } }
    const patch = withAiProvider(profile, 'chatgpt')
    const saved = { ...profile, ...patch }
    expect(aiProviderOf(saved)).toBe('chatgpt')
    expect(saved.program?.lengthWeeks).toBe(8)
    expect(saved.program?.muscleProfile).toEqual({ model: 'female' })
    expect(aiProviderOf({ ...saved, ...withAiProvider(saved, 'claude') })).toBe('claude')
  })

  it('offers Claude first, then ChatGPT, by name', () => {
    expect(AI_PROVIDER_IDS).toEqual(['claude', 'chatgpt'])
    expect(AI_PROVIDER_IDS.map((id) => AI_PROVIDERS[id].name)).toEqual(['Claude', 'ChatGPT'])
  })
})
