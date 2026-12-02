import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { Button } from './Button'
import { openClaudeApp, openClaudeWeb } from '../../lib/openClaude'

export function OpenClaudeButton({
  text, onCopied, appMissing: appMissingInitially = false, onOpened,
}: {
  text: string
  onCopied?: () => void
  appMissing?: boolean
  onOpened?: () => void
}) {
  const [appMissing, setAppMissing] = useState(appMissingInitially)

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      onCopied?.()
    } catch {
    }
  }

  async function handleOpenApp() {
    setAppMissing(false)
    await copy()
    const opened = await openClaudeApp(text)
    if (opened) onOpened?.()
    else setAppMissing(true)
  }

  async function handleOpenWeb() {
    const copying = copy()
    openClaudeWeb(text)
    onOpened?.()
    await copying
  }

  return (
    <div className="flex flex-col gap-2">
      <Button onClick={handleOpenApp} fullWidth size="lg">
        <ExternalLink size={18} aria-hidden />
        Open Claude app
      </Button>
      {appMissing ? (
        <p className="text-xs text-center text-[#a8a29e]">
          Claude app didn't open?{' '}
          <button type="button" onClick={handleOpenWeb} className="text-[#d97756] font-medium underline underline-offset-2">
            Use claude.ai in your browser
          </button>
        </p>
      ) : (
        <button type="button" onClick={handleOpenWeb} className="py-2 text-xs text-[#949494] hover:text-[#a8a29e]">
          or open claude.ai in your browser
        </button>
      )}
    </div>
  )
}
