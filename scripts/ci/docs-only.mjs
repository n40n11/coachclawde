import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { docsOnly } from './prChecks.mjs'

const changed = execFileSync('git', ['diff', '--name-only', 'HEAD^1', 'HEAD'], { encoding: 'utf8' })
  .split('\n')
  .filter(Boolean)
const result = docsOnly(changed)

console.log(result ? 'Docs only: skipping the rest of this check.' : 'Changes app code: running the full check.')
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `docs_only=${result}\n`)
