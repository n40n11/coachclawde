import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'vitest'
import { runInNewContext } from 'node:vm'

const origin = 'https://coachclawde.almostprint.com'
for (const [oldPath, newPath] of [
  ['/coachclawde/join/example?from=email#invite', '/join/example?from=email#invite'],
  ['/coachclawde/login?code=example#recovery', '/login?code=example#recovery'],
  ['/coachclawde/retired.html', '/'],
]) {
  test(`old bookmark ${oldPath} opens its canonical destination`, () => {
    const html = readFileSync(new URL('../site/redirect.html', import.meta.url), 'utf8')
    const location = new URL(oldPath, 'https://n40n11.github.io')
    let destination
    location.replace = url => { destination = String(url) }
    runInNewContext(html.match(/<script>([\s\S]+?)<\/script>/)[1], { location, URL })
    assert.equal(destination, origin + newPath)
  })
}

test('the website root is the marketing page; only missing paths redirect', () => {
  const workflow = readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8')
  assert.match(workflow, /cp -r site pages/)
  assert.match(workflow, /mv pages\/redirect\.html pages\/404\.html/)
  assert.doesNotMatch(workflow, /redirect\.html pages\/index\.html/)
})

test('only the named production aliases redirect before the SPA rewrite', () => {
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url)))
  const hosts = config.redirects?.flatMap(rule => rule.has.map(condition => condition.value)) ?? []
  assert.ok(hosts.includes('coachclawde.vercel.app'))
  for (const rule of config.redirects) {
    assert.equal(rule.has[0].type, 'host')
    assert.match(rule.has[0].value, /^[\w-]+\.vercel\.app$/)
    assert.equal(rule.destination, origin + rule.source)
    assert.equal(rule.permanent, true)
  }
})

test('the old Vercel address redirects its home page, not just deep links', () => {
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url)))
  const root = config.redirects.find(rule => rule.source === '/')
  assert.equal(root?.has[0].value, 'coachclawde.vercel.app')
  assert.equal(root.destination, origin + '/')
})
