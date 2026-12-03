export const TYPE_LABELS = ['feature', 'fix', 'internal']

const NO_NEW_TEST_LABELS = {
  'manual-test': 'labelled manual-test: UI only, checked on the phone.',
  internal: 'labelled internal: nothing visible changed.',
}

export function docsOnly(paths) {
  return paths.length > 0 && paths.every((p) => p.endsWith('.md') || p.startsWith('docs/'))
}

export function isTestFile(path) {
  return /\.(test|spec)\.[cm]?[jt]sx?$/.test(path)
}

export function labelVerdict(labels) {
  const types = labels.filter((l) => TYPE_LABELS.includes(l))
  if (types.length === 1) return { ok: true, message: `Release label: ${types[0]}.` }
  const list = TYPE_LABELS.join(', ')
  return {
    ok: false,
    message: types.length
      ? `Only one release label allowed, found: ${types.join(', ')}.`
      : `Add exactly one release label: ${list}.`,
  }
}

export function skipReason(labels) {
  const label = Object.keys(NO_NEW_TEST_LABELS).find((l) => labels.includes(l))
  return label ? NO_NEW_TEST_LABELS[label] : null
}

export function collectResults(report, root) {
  const tests = new Map()
  const brokenFiles = new Set()
  const prefix = root.replaceAll('\\', '/').replace(/\/$/, '') + '/'
  for (const file of report.testResults ?? []) {
    const abs = file.name.replaceAll('\\', '/')
    const rel = abs.startsWith(prefix) ? abs.slice(prefix.length) : abs
    const results = file.assertionResults ?? []
    if (file.status === 'failed' && results.length === 0) brokenFiles.add(rel)
    for (const t of results) tests.set(`${rel} :: ${t.fullName}`, t.status)
  }
  return { tests, brokenFiles }
}

export function newTestVerdict({ head, base, onMain }) {
  const failsOnMain = (key) =>
    onMain.tests.has(key) ? onMain.tests.get(key) === 'failed' : onMain.brokenFiles.has(key.split(' :: ')[0])
  const keys = [...head.tests.keys()]
  const failing = keys.filter(failsOnMain)
  const hollow = keys.filter((k) => !base.tests.has(k) && !failsOnMain(k))
  return { ok: failing.length > 0 && hollow.length === 0, failing, hollow }
}
