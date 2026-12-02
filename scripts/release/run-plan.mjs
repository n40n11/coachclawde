import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { changedAreas, latestRelease, nextVersion, releaseBlocker } from './plan.mjs'

const sh = (cmd, ...args) => execFileSync(cmd, args, { encoding: 'utf8' }).trim()
const lines = (s) => s.split('\n').filter(Boolean)

const last = latestRelease(lines(sh('git', 'tag', '--list', 'v*')))
if (!last) fail('No vX.Y.Z tag found: the first release (v0.2.4) is tagged by hand. See docs/DEVELOPING.md → Releasing.')
const shipped = `v${last}^`

const commits = lines(sh('git', 'rev-list', '--first-parent', `${shipped}..HEAD`))
const prs = new Map()
for (const sha of commits) {
  const found = prsForCommit(sha)
  for (const p of found) {
    if (p.merged_at) prs.set(p.number, { number: p.number, title: p.title, labels: p.labels.map((l) => l.name) })
  }
}

const areas = changedAreas(lines(sh('git', 'diff', '--name-only', shipped, 'HEAD')))
const merged = [...prs.values()].sort((a, b) => a.number - b.number)
const version = nextVersion(last, merged, areas.migrations)

const blocker = version ? releaseBlocker(areas, process.env.APPLIED === 'true') : null

const summary = [
  version ? `## Release v${version}` : '## Nothing to release',
  '',
  `Last release: v${last}. ${merged.length} PR(s) merged since:`,
  ...merged.map((p) => `- #${p.number} ${p.title} (${p.labels.join(', ') || 'no labels'})`),
  '',
  `Database changes: ${areas.migrations ? 'yes, apply them to production before releasing' : 'none'}`,
  `Edge Function changes: ${areas.functions ? 'yes, deploy it before releasing' : 'none'}`,
  ...(blocker ? ['', `**Waiting:** ${blocker}`] : []),
].join('\n')
console.log(summary)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`)
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `version=${version ?? ''}\n`)
if (blocker && process.env.DRY_RUN === 'false') fail(blocker)

function prsForCommit(sha) {
  try {
    return JSON.parse(execFileSync('gh', ['api', `repos/{owner}/{repo}/commits/${sha}/pulls`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
  } catch {
    console.log(`::warning::GitHub has no PRs for commit ${sha.slice(0, 7)}; counting it as unlabelled.`)
    return []
  }
}

function fail(message) {
  console.log(`::error::${message}`)
  process.exit(1)
}
