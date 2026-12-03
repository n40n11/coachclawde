import { describe, expect, it } from 'vitest'
import { copyPrompt, handOffPrompt, openInBrowser, type HandoffEnv } from './aiHandoff'
import { buildConvertPlanPrompt, buildModifyPlanPrompt, buildWeekPlanPrompt } from './promptBuilder'
import { DEFAULT_PROFILE } from './profileData'
import { withAiProvider } from './aiProvider'
import type { AiProvider, UserProfile, WeekPlan } from '../types'

function fakeEnv({ copyFails = false, appOpens = true } = {}) {
  const calls: string[] = []
  const copied: string[] = []
  const env: HandoffEnv = {
    copy: async (text) => {
      calls.push('copy')
      if (copyFails) throw new Error('denied')
      copied.push(text)
    },
    openApp: async (url) => { calls.push(`app ${url}`); return appOpens },
    openWeb: (url) => { calls.push(`web ${url}`) },
  }
  return { env, calls, copied }
}

const monday = new Date('2026-10-05T00:00:00')
const lastWeek: WeekPlan = {
  id: 'plan-2026-09-28', weekStartDate: '2026-09-28', availableDays: ['Mon'], userNotes: '', createdAt: '2026-09-27T10:00:00Z',
  sessions: [{ id: 's1', date: '2026-09-28', dayOfWeek: 'Mon', type: 'weights', title: 'Full body', focus: 'Full body', estimatedMinutes: 45, intensity: 'moderate', warmup: 'Ramp up', exercises: [] }],
}

function everyPrompt(profile: UserProfile): Record<string, string> {
  return {
    week: buildWeekPlanPrompt(['Mon', 'Thu'], 'Short on time', 45, undefined, monday, profile, [], monday),
    program: buildWeekPlanPrompt(['Mon', 'Thu'], 'Follow the program GZCLP', 60, undefined, monday, profile, [], monday),
    modify: buildModifyPlanPrompt(lastWeek, 'Swap squats for leg press', ['Mon'], monday, profile),
    convert: buildConvertPlanPrompt('Mon: Squat 5 × 5', ['Mon'], monday, profile),
  }
}

describe('handing a plan prompt to Claude', () => {
  it('copies first, then opens the Claude app with the prompt filled in', async () => {
    const { env, calls, copied } = fakeEnv()
    const result = await handOffPrompt('Plan my week', 'claude', env)
    expect(calls).toEqual(['copy', 'app claude://claude.ai/new?q=Plan%20my%20week'])
    expect(copied).toEqual(['Plan my week'])
    expect(result).toEqual({ copied: true, opened: true })
  })

  it('leaves the prompt on the clipboard and reports the app missing when it does not open', async () => {
    const { env, copied } = fakeEnv({ appOpens: false })
    expect(await handOffPrompt('Plan my week', 'claude', env)).toEqual({ copied: true, opened: false })
    expect(copied).toEqual(['Plan my week'])
  })

  it('does not leave the app when the clipboard is refused, so the prompt can be shown instead', async () => {
    const { env, calls } = fakeEnv({ copyFails: true })
    expect(await handOffPrompt('Plan my week', 'claude', env)).toEqual({ copied: false, opened: false })
    expect(calls).toEqual(['copy'])
  })

  it('opens claude.ai in the browser from the fallback link', async () => {
    const { env, calls } = fakeEnv()
    await openInBrowser('Plan my week', 'claude', env)
    expect(calls).toEqual(['copy', 'web https://claude.ai/new?q=Plan%20my%20week'])
  })
})

describe('handing a plan prompt to ChatGPT', () => {
  it('starts the copy, then opens ChatGPT with the prompt filled in, within the tap', async () => {
    const { env, calls, copied } = fakeEnv()
    const result = await handOffPrompt('Plan my week', 'chatgpt', env)
    expect(calls).toEqual(['copy', 'web https://chatgpt.com/?q=Plan%20my%20week'])
    expect(copied).toEqual(['Plan my week'])
    expect(result).toEqual({ copied: true, opened: true })
  })

  it('never tries the Claude app', async () => {
    const { env, calls } = fakeEnv()
    await handOffPrompt('Plan my week', 'chatgpt', env)
    await openInBrowser('Plan my week', 'chatgpt', env)
    expect(calls.some((c) => c.startsWith('app') || c.includes('claude'))).toBe(false)
  })

  it('still opens ChatGPT when the clipboard is refused, and says the copy failed', async () => {
    const { env, calls } = fakeEnv({ copyFails: true })
    expect(await handOffPrompt('Plan my week', 'chatgpt', env)).toEqual({ copied: false, opened: true })
    expect(calls[1]).toBe('web https://chatgpt.com/?q=Plan%20my%20week')
  })
})

describe('the prompt handed over', () => {
  it('opens a prompt too long for a link without prefill, and copies it whole', async () => {
    const long = 'x'.repeat(40_000)
    for (const provider of ['claude', 'chatgpt'] as AiProvider[]) {
      const { env, calls, copied } = fakeEnv()
      await handOffPrompt(long, provider, env)
      expect(calls[1]).toMatch(/^(app claude:\/\/claude\.ai\/new|web https:\/\/chatgpt\.com\/)$/)
      expect(copied).toEqual([long])
    }
  })

  it('is the same full prompt from every entry point whichever provider is chosen', async () => {
    const asClaude = everyPrompt({ ...DEFAULT_PROFILE, ...withAiProvider(DEFAULT_PROFILE, 'claude') })
    const asChatGpt = everyPrompt({ ...DEFAULT_PROFILE, ...withAiProvider(DEFAULT_PROFILE, 'chatgpt') })
    expect(asChatGpt).toEqual(asClaude)
    for (const [entry, prompt] of Object.entries(asClaude)) {
      for (const provider of ['claude', 'chatgpt'] as AiProvider[]) {
        const { env, copied, calls } = fakeEnv()
        await handOffPrompt(prompt, provider, env)
        expect(copied, `${entry} via ${provider}`).toEqual([prompt])
        expect(decodeURIComponent(calls[1].split('?q=')[1])).toBe(prompt)
      }
    }
  })

  it('copies the prompt alone for "just copy the prompt"', async () => {
    const { env, calls, copied } = fakeEnv()
    expect(await copyPrompt('Plan my week', env)).toBe(true)
    expect(calls).toEqual(['copy'])
    expect(copied).toEqual(['Plan my week'])
    expect(await copyPrompt('Plan my week', fakeEnv({ copyFails: true }).env)).toBe(false)
  })
})
