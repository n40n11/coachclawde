export const CLAUDE_APP_URL = 'claude://claude.ai/new'
export const CLAUDE_WEB_URL = 'https://claude.ai/new'

const MAX_PREFILL_URL_LENGTH = 30_000

export function withPrompt(base: string, prompt?: string): string {
  if (!prompt) return base
  const url = `${base}?q=${encodeURIComponent(prompt)}`
  return url.length <= MAX_PREFILL_URL_LENGTH ? url : base
}

export function openClaudeApp(prompt?: string, timeoutMs = 1500): Promise<boolean> {
  return new Promise((resolve) => {
    let left = false
    const markLeft = () => { left = true }
    const onVisibility = () => { if (document.visibilityState === 'hidden') markLeft() }
    window.addEventListener('blur', markLeft)
    window.addEventListener('pagehide', markLeft)
    document.addEventListener('visibilitychange', onVisibility)

    window.location.href = withPrompt(CLAUDE_APP_URL, prompt)

    setTimeout(() => {
      window.removeEventListener('blur', markLeft)
      window.removeEventListener('pagehide', markLeft)
      document.removeEventListener('visibilitychange', onVisibility)
      resolve(left)
    }, timeoutMs)
  })
}

export function openClaudeWeb(prompt?: string) {
  window.open(withPrompt(CLAUDE_WEB_URL, prompt), '_blank', 'noopener,noreferrer')
}
