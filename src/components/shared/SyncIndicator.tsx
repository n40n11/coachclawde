import { useSettingsStore } from '../../store/useSettingsStore'
import { useAppStore } from '../../store/useAppStore'
import { useAuth } from '../../auth/AuthProvider'
import { syncBadge } from '../../lib/syncBadge'
import { Cloud, CloudOff, CloudUpload, Loader, CheckCircle, AlertCircle } from 'lucide-react'
import { formatDistanceToNow, parseISO } from 'date-fns'

export function SyncIndicator() {
  const { user, configured } = useAuth()
  const { syncStatus, syncError, lastSyncAt } = useSettingsStore()
  const pending = useAppStore((s) => s.outbox.length)

  // Signed out (or running in local-only mode) — nothing is syncing.
  if (!configured || !user) {
    return (
      <div className="flex items-center gap-1.5 text-[#858585]">
        <CloudOff size={13} aria-hidden />
        <span className="text-2xs">{configured ? 'Signed out' : 'Local only'}</span>
      </div>
    )
  }

  const badge = syncBadge(syncStatus, pending, lastSyncAt)

  if (badge.kind === 'syncing') {
    return (
      <div className="flex items-center gap-1.5 text-[#949494]">
        <Loader size={13} className="motion-safe:animate-spin" aria-hidden />
        <span className="text-2xs">Syncing…</span>
      </div>
    )
  }

  if (badge.kind === 'waiting') {
    // Sent again when the signal or the app comes back (lib/retryPending).
    return (
      <div className="flex items-center gap-1.5 text-amber-400" title={syncError ?? ''}>
        <CloudUpload size={13} aria-hidden />
        <span className="text-2xs">{badge.label}</span>
      </div>
    )
  }

  if (badge.kind === 'failed') {
    // The reason is shown on hover and read out with the label (a `title`
    // alone is mouse-only).
    return (
      <div className="flex items-center gap-1.5 text-red-400" title={syncError ?? ''}>
        <AlertCircle size={13} aria-hidden />
        <span className="text-2xs">Sync failed{syncError && <span className="sr-only">: {syncError}</span>}</span>
      </div>
    )
  }

  if (badge.kind === 'synced') {
    return (
      <div className="flex items-center gap-1.5 text-emerald-500">
        <CheckCircle size={13} aria-hidden />
        <span className="text-2xs">{formatDistanceToNow(parseISO(badge.at), { addSuffix: true })}</span>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-1.5 text-[#858585]">
      <Cloud size={13} aria-hidden />
      <span className="text-2xs">Auto-sync on</span>
    </div>
  )
}
