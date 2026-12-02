import type { SyncStatus } from './supabaseSync'

export type SyncBadge =
  | { kind: 'syncing' }
  | { kind: 'waiting'; label: string }
  | { kind: 'failed' }
  | { kind: 'synced'; at: string }
  | { kind: 'idle' }

export function syncBadge(status: SyncStatus, pending: number, lastSyncAt: string | null): SyncBadge {
  if (status === 'syncing') return { kind: 'syncing' }
  if (pending > 0) return { kind: 'waiting', label: `${pending} ${pending === 1 ? 'change' : 'changes'} waiting` }
  if (status === 'error') return { kind: 'failed' }
  if (status === 'success' && lastSyncAt) return { kind: 'synced', at: lastSyncAt }
  return { kind: 'idle' }
}
