import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthProvider'
import { useAutoSync } from '../hooks/useAutoSync'
import { useAppStore } from '../store/useAppStore'
import { retryPendingOnReturn } from '../lib/retryPending'
import { pushOnChange } from '../lib/pushOnChange'
import { analytics } from '../lib/track'
import { ClawdeMark } from '../components/shared/ClawdeMark'
import { AppShell } from '../components/layout/AppShell'
import { bootScreen } from '../lib/appShell'

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading, configured } = useAuth()
  const { pull, syncNow } = useAutoSync()
  const reset = useAppStore((s) => s.reset)
  const hasLocalData = useAppStore((s) => !!s.profile.onboarded)
  const identity = user?.id ?? null
  const lastIdentity = useRef<string | null>(null)
  const [pulled, setPulled] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => {
    if (!configured) return
    if (identity) {
      if (lastIdentity.current !== identity) {
        lastIdentity.current = identity
        setPulled(false)
        void pull().finally(() => setPulled(true))
      }
    } else if (lastIdentity.current !== null) {
      lastIdentity.current = null
      setPulled(false)
      reset()
    }
  }, [configured, identity, pull, reset])

  useEffect(() => {
    if (!configured || !identity) return
    return retryPendingOnReturn({
      win: window,
      doc: document,
      isOnline: () => navigator.onLine,
      hasPending: () => useAppStore.getState().outbox.length > 0,
      push: syncNow,
    })
  }, [configured, identity, syncNow])

  useEffect(() => {
    if (!configured || !identity) return
    void analytics.flush()
    return retryPendingOnReturn({
      win: window,
      doc: document,
      isOnline: () => navigator.onLine,
      hasPending: () => analytics.pending() > 0,
      push: analytics.flush,
    })
  }, [configured, identity])

  useEffect(() => {
    if (!configured || !identity) return
    return pushOnChange({
      subscribe: (onChange) => useAppStore.subscribe((s, prev) => onChange(s.outbox, prev.outbox)),
      push: syncNow,
    })
  }, [configured, identity, syncNow])

  const screen = bootScreen({ configured, loading, identity, pulled, hasLocalData, pathname })

  if (screen === 'shell') {
    return (
      <AppShell loading>
        <div className="flex min-h-svh items-center justify-center">
          <ClawdeMark size={56} idle />
          <p role="status" className="sr-only">Loading your training…</p>
        </div>
      </AppShell>
    )
  }

  if (screen === 'splash') {
    return (
      <main className="flex items-center justify-center min-h-svh bg-[#0a0a0a]">
        <ClawdeMark size={56} idle />
        <p role="status" className="sr-only">Loading your training…</p>
      </main>
    )
  }

  if (screen === 'login') return <Navigate to="/login" replace />

  return <>{children}</>
}
