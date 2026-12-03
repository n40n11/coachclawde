import { useAppStore } from '../store/useAppStore'
import { aiProviderOf, withAiProvider, type AiProvider } from '../lib/aiProvider'

export function useAiProvider(): [AiProvider, (provider: AiProvider) => void] {
  const profile = useAppStore((s) => s.profile)
  const setProfile = useAppStore((s) => s.setProfile)
  return [aiProviderOf(profile), (provider) => setProfile(withAiProvider(profile, provider))]
}
