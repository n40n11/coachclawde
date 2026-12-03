export const BASELINE = '0006'

const MIGRATION = /^(\d{4})_.+\.sql$/

export function pendingMigrations(files, appliedNames, baseline = BASELINE) {
  const applied = new Set(appliedNames)
  const migrations = files.filter((f) => MIGRATION.test(f)).sort()
  const newest = migrations.filter((f) => applied.has(f.slice(0, -4))).at(-1)
  const pending = migrations.filter((f) => f.slice(0, 4) > baseline && !applied.has(f.slice(0, -4)))
  const late = pending.filter((f) => newest && f < newest)
  if (late.length > 0) {
    throw new Error(
      `${late.map((f) => f.slice(0, -4)).join(', ')} sorts before ${newest.slice(0, -4)}, which is already applied. ` +
        'Renumber it after the newest migration.',
    )
  }
  return pending
}

export function migrationVersion(now, index) {
  return new Date(now.getTime() + index * 1000).toISOString().replace(/\D/g, '').slice(0, 14)
}
