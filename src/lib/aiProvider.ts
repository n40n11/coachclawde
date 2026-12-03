import type { AiProvider, UserProfile } from '../types'
import { DEFAULT_PROFILE } from './profileData'

export type { AiProvider }

export interface AiProviderInfo {
  id: AiProvider
  name: string
  hint: string
}

export const DEFAULT_AI_PROVIDER: AiProvider = 'claude'

export const AI_PROVIDERS: Record<AiProvider, AiProviderInfo> = {
  claude: { id: 'claude', name: 'Claude', hint: 'Opens the Claude app, or claude.ai' },
  chatgpt: { id: 'chatgpt', name: 'ChatGPT', hint: 'Opens ChatGPT' },
}

export const AI_PROVIDER_IDS = Object.keys(AI_PROVIDERS) as AiProvider[]

export function isAiProvider(value: unknown): value is AiProvider {
  return typeof value === 'string' && (AI_PROVIDER_IDS as string[]).includes(value)
}

export function aiProviderOf(profile: Pick<UserProfile, 'program'> | null | undefined): AiProvider {
  const saved = profile?.program?.aiProvider
  return isAiProvider(saved) ? saved : DEFAULT_AI_PROVIDER
}

export function withAiProvider(profile: Pick<UserProfile, 'program'>, provider: AiProvider): Partial<UserProfile> {
  const program = profile.program ?? DEFAULT_PROFILE.program!
  return { program: { ...program, aiProvider: provider } }
}
