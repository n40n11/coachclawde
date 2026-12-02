import { describe, expect, it } from 'vitest'
import { syncBadge } from './syncBadge'

describe('syncBadge', () => {
  it('says how many changes are waiting while they have not been pushed', () => {
    expect(syncBadge('success', 3, '2026-11-30T10:00:00.000Z')).toEqual({ kind: 'waiting', label: '3 changes waiting' })
    expect(syncBadge('idle', 1, null)).toEqual({ kind: 'waiting', label: '1 change waiting' })
  })

  it('shows changes waiting, not a failure, when an offline push failed and will be retried', () => {
    expect(syncBadge('error', 2, null)).toEqual({ kind: 'waiting', label: '2 changes waiting' })
  })
})
