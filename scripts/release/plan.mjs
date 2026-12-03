const parse = (v) => v.split('.').map(Number)

export function nextVersion(last, prs, migrations) {
  if (prs.length === 0 && !migrations) return null
  const [major, minor, patch] = parse(last)
  const isMinor = migrations || prs.some((p) => p.labels.includes('feature'))
  return isMinor ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`
}

export function changedAreas(files) {
  return {
    migrations: files.some((f) => f.startsWith('supabase/migrations/')),
    functions: files.some((f) => f.startsWith('supabase/functions/')),
  }
}

export function latestRelease(tags) {
  const versions = tags.filter((t) => /^v\d+\.\d+\.\d+$/.test(t)).map((t) => t.slice(1))
  versions.sort((a, b) => {
    const [pa, pb] = [parse(a), parse(b)]
    return pa[0] - pb[0] || pa[1] - pb[1] || pa[2] - pb[2]
  })
  return versions.at(-1) ?? null
}

export function releaseBlocker(areas, functionsApplied, migrationsApplied) {
  const waiting = []
  if (areas.migrations && !migrationsApplied) {
    waiting.push(
      'This release includes a database change (supabase/migrations) and the last "Apply migrations" run on main ' +
        'did not succeed. Check that run (Actions → Apply migrations), re-run it, then run Release again.',
    )
  }
  if (areas.functions && !functionsApplied) {
    waiting.push(
      'This release includes an Edge Function change (supabase/functions). Deploy it to production first ' +
        '(ask Claude), then run Release again with "Edge Function changes deployed" ticked.',
    )
  }
  return waiting.length ? waiting.join(' ') : null
}
