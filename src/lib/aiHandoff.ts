import type { AiProvider } from './aiProvider'

export const CLAUDE_APP_URL = 'claude://claude.ai/new'
export const CLAUDE_WEB_URL = 'https://claude.ai/new'
export const CHATGPT_WEB_URL = 'https://chatgpt.com/'

const MAX_PREFILL_URL_LENGTH = 30_000
const APP_OPEN_TIMEOUT_MS = 1500

export interface HandoffEnv {
  copy: (text: string) => Promise<void>
  openApp: (url: string) => Promise<boolean>
  openWeb: (url: string) => void
}

export interface HandoffResult {
  copied: boolean
  opened: boolean
}

export function withPrompt(base: string, prompt?: string): string {
  if (!prompt) return base
  const url = `${base}?q=${encodeURIComponent(prompt)}`
  return url.length <= MAX_PREFILL_URL_LENGTH ? url : base
}

export function appUrl(provider: AiProvider, prompt?: string): string | null {
  return provider === 'claude' ? withPrompt(CLAUDE_APP_URL, prompt) : null
}

export function webUrl(provider: AiProvider, prompt?: string): string {
  return withPrompt(provider === 'claude' ? CLAUDE_WEB_URL : CHATGPT_WEB_URL, prompt)
}

async function tryCopy(env: HandoffEnv, prompt: string): Promise<boolean> {
  try {
    await env.copy(prompt)
    return true
  } catch {
    return false
  }
}

export async function copyPrompt(prompt: string, env: HandoffEnv = browserEnv()): Promise<boolean> {
  return tryCopy(env, prompt)
}

export async function openInBrowser(prompt: string, provider: AiProvider, env: HandoffEnv = browserEnv()): Promise<HandoffResult> {
  const copying = tryCopy(env, prompt)
  env.openWeb(webUrl(provider, prompt))
  return { copied: await copying, opened: true }
}

export async function handOffPrompt(prompt: string, provider: AiProvider, env: HandoffEnv = browserEnv()): Promise<HandoffResult> {
  const app = appUrl(provider, prompt)
  if (!app) return openInBrowser(prompt, provider, env)
  const copied = await tryCopy(env, prompt)
  if (!copied) return { copied, opened: false }
  return { copied, opened: await env.openApp(app) }
}

export function leavesPage(url: string, timeoutMs = APP_OPEN_TIMEOUT_MS): Promise<boolean> {
  return new Promise((resolve) => {
    let left = false
    const markLeft = () => { left = true }
    const onVisibility = () => { if (document.visibilityState === 'hidden') markLeft() }
    window.addEventListener('blur', markLeft)
    window.addEventListener('pagehide', markLeft)
    document.addEventListener('visibilitychange', onVisibility)

    window.location.href = url

    setTimeout(() => {
      window.removeEventListener('blur', markLeft)
      window.removeEventListener('pagehide', markLeft)
      document.removeEventListener('visibilitychange', onVisibility)
      resolve(left)
    }, timeoutMs)
  })
}

export function browserEnv(): HandoffEnv {
  return {
    copy: (text) => navigator.clipboard.writeText(text),
    openApp: (url) => leavesPage(url),
    openWeb: (url) => { window.open(url, '_blank', 'noopener,noreferrer') },
  }
}
