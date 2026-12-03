import { useId } from 'react'
import { ChoiceChip, ChoiceGroup } from '../shared/Choice'
import { chipLook } from '../shared/chipLook'
import { useAiProvider } from '../../hooks/useAiProvider'
import { AI_PROVIDER_IDS, AI_PROVIDERS, type AiProvider } from '../../lib/aiProvider'

export function AiProviderChoices({
  value, onChange, legend = 'Which AI writes your plans?', hint = true,
}: {
  value: AiProvider
  onChange: (provider: AiProvider) => void
  legend?: string
  hint?: boolean
}) {
  const name = useId()
  return (
    <div>
      <ChoiceGroup legend={legend} className="grid grid-cols-2 gap-2">
        {AI_PROVIDER_IDS.map((id) => (
          <ChoiceChip
            key={id}
            name={name}
            value={id}
            checked={value === id}
            onChange={() => onChange(id)}
            className={chipLook(value === id)}
          >
            {AI_PROVIDERS[id].name}
          </ChoiceChip>
        ))}
      </ChoiceGroup>
      {hint && (
        <p className="mt-2 text-xs text-[#949494]">
          {AI_PROVIDERS[value].hint} with your plan prompt. It's copied too, so you can paste it if the chat is empty.
        </p>
      )}
    </div>
  )
}

export function AiProviderPicker(props: { legend?: string; hint?: boolean }) {
  const [provider, setProvider] = useAiProvider()
  return <AiProviderChoices value={provider} onChange={setProvider} {...props} />
}
