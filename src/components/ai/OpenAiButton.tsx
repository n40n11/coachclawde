import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { Button } from '../shared/Button'
import { handOffPrompt, openInBrowser } from '../../lib/aiHandoff'
import { AI_PROVIDERS, type AiProvider } from '../../lib/aiProvider'

export function OpenAiButton({
  provider, text, onCopied, appMissing: appMissingInitially = false, onOpened,
}: {
  provider: AiProvider
  text: string
  onCopied?: () => void
  appMissing?: boolean
  onOpened?: () => void
}) {
  const [appMissing, setAppMissing] = useState(appMissingInitially)
  const name = AI_PROVIDERS[provider].name

  async function handleOpen() {
    setAppMissing(false)
    const { copied, opened } = await handOffPrompt(text, provider)
    if (copied) onCopied?.()
    if (opened) onOpened?.()
    else setAppMissing(true)
  }

  async function handleOpenWeb() {
    const { copied } = await openInBrowser(text, provider)
    onOpened?.()
    if (copied) onCopied?.()
  }

  return (
    <div className="flex flex-col gap-2">
      <Button onClick={handleOpen} fullWidth size="lg">
        <ExternalLink size={18} aria-hidden />
        {provider === 'claude' ? `Open ${name} app` : `Open ${name}`}
      </Button>
      {provider === 'claude' && (appMissing ? (
        <p className="text-xs text-center text-[#a8a29e]">
          {name} app didn't open?{' '}
          <button type="button" onClick={handleOpenWeb} className="text-[#d97756] font-medium underline underline-offset-2">
            Use claude.ai in your browser
          </button>
        </p>
      ) : (
        <button type="button" onClick={handleOpenWeb} className="py-2 text-xs text-[#949494] hover:text-[#a8a29e]">
          or open claude.ai in your browser
        </button>
      ))}
    </div>
  )
}
