import { describe, expect, it } from 'vitest'

const sources = import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/**/*.test.*', '!/src/**/*.testdata.*'], { query: '?raw', import: 'default', eager: true })
const files = Object.entries(sources).map(([path, text]) => ({ path: path.replace(/^\/src\//, ''), text }))
const HANDOFF = 'lib/aiHandoff.ts'

describe('every plan prompt entry point', () => {
  it('opens an AI only through the handoff', () => {
    const links = files.filter((f) => f.path !== HANDOFF && /claude:\/\/|claude\.ai\/new|chatgpt\.com/.test(f.text))
    expect(links.map((f) => f.path)).toEqual([])
  })

  it('copies and opens prompts through the handoff with the chosen provider', () => {
    const callers = files.filter((f) => /from '[./]+\/(lib\/)?promptBuilder'/.test(f.text) && !f.path.startsWith('lib/'))
    expect(callers.length).toBeGreaterThan(0)
    for (const f of callers) {
      expect(f.text, f.path).not.toMatch(/clipboard\.writeText|openClaude/)
      expect(f.text, f.path).toMatch(/from '[./]+\/lib\/aiHandoff'/)
      expect(f.text, f.path).toMatch(/useAiProvider\(\)/)
    }
  })

  it('names the chosen provider on the buttons that hand a prompt over', () => {
    const buttons = files.filter((f) => /^components\/(plan|shared|ai)\//.test(f.path) || f.path === 'pages/WeekPlanner.tsx')
    const hardcoded = buttons.filter((f) => /(Open|with|from) Claude\b|Claude app|Opening Claude/.test(f.text))
    expect(hardcoded.map((f) => f.path)).toEqual([])
  })
})
