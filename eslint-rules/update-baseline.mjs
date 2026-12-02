import { writeFileSync } from 'node:fs'
import { ESLint } from 'eslint'
import { commentCounts } from './no-comments.mjs'

await new ESLint({ ruleFilter: ({ ruleId }) => ruleId === 'local/no-comments' }).lintFiles(['.'])
const baseline = Object.fromEntries(
  [...commentCounts].filter(([, n]) => n > 0).sort(([a], [b]) => a.localeCompare(b)),
)
writeFileSync(new URL('./comment-baseline.json', import.meta.url), JSON.stringify(baseline, null, 2) + '\n')
const total = Object.values(baseline).reduce((a, b) => a + b, 0)
console.log(`${Object.keys(baseline).length} files still have comments (${total} in all).`)
