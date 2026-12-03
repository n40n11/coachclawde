import { describe, expect, it } from 'vitest'
import { migrationVersion, pendingMigrations } from './plan.mjs'

const files = ['0001_init.sql', '0006_check_ins.sql', '0007_rest_alarms.sql', '0008_pilot_analytics.sql', '0009_x.sql']

describe('pendingMigrations', () => {
  it('returns nothing when every migration after the baseline is recorded', () => {
    expect(pendingMigrations(files, ['0007_rest_alarms', '0008_pilot_analytics', '0009_x'])).toEqual([])
  })

  it('treats migrations up to 0006 as applied, since they predate the history table', () => {
    expect(pendingMigrations(files, ['0007_rest_alarms', '0008_pilot_analytics'])).toEqual(['0009_x.sql'])
  })

  it('returns new migrations in numerical order, ignoring other files', () => {
    const more = ['0011_b.sql', 'README.md', '0010_a.sql', ...files]
    expect(pendingMigrations(more, ['0007_rest_alarms', '0008_pilot_analytics', '0009_x'])).toEqual(['0010_a.sql', '0011_b.sql'])
  })

  it('refuses a new migration numbered below one already applied', () => {
    expect(() => pendingMigrations(files, ['0007_rest_alarms', '0009_x'])).toThrow(/0008_pilot_analytics/)
  })
})

describe('migrationVersion', () => {
  it('is a UTC timestamp, one second apart for each migration in a run', () => {
    const now = new Date(Date.UTC(2026, 11, 2, 23, 59, 59))
    expect(migrationVersion(now, 0)).toBe('20261202235959')
    expect(migrationVersion(now, 1)).toBe('20261203000000')
  })
})
