import { useCallback } from 'react'
import { useAppStore } from '../store/useAppStore'
import { useSettingsStore } from '../store/useSettingsStore'
import { useAuth } from '../auth/AuthProvider'
import { pushWeekPlans, pushLoggedSession, pushProfile, pullAll, deleteLoggedSession } from '../lib/supabaseSync'
import { analytics } from '../lib/track'
import { flushOutbox, mergeRemote, oneAtATime, seedOutbox, type Pusher } from '../lib/outbox'

const flushInOrder = oneAtATime(async (userId: string): Promise<boolean> => {
  const state = useAppStore.getState()
  const outbox = state.outbox
  if (!outbox.length) return true
  const push: Pusher = {
    profile: (p) => pushProfile(userId, p),
    plan: (p) => pushWeekPlans(userId, [p]),
    session: (s) => pushLoggedSession(userId, s),
    deleteSession: (id) => deleteLoggedSession(userId, id),
  }
  const left = await flushOutbox(outbox, state, push)
  state.clearPushed(outbox.filter((e) => !left.includes(e)))
  return left.length === 0
})

export function useAutoSync() {
  const { user } = useAuth()
  const { setSyncStatus, markSynced } = useSettingsStore()

  const fail = useCallback(
    (e: unknown, fallback: string) =>
      setSyncStatus('error', e instanceof Error ? e.message : fallback),
    [setSyncStatus]
  )

  const flush = useCallback(async (): Promise<boolean> => {
    if (!user) return true
    return flushInOrder(user.id)
  }, [user])

  const pushPending = useCallback(async () => {
    if (!user) return
    setSyncStatus('syncing')
    try {
      if (await flush()) {
        markSynced()
        void analytics.flush()
      } else {
        setSyncStatus('error', "Some changes haven't reached your account yet. They'll be sent when you're back online.")
      }
    } catch (e: unknown) {
      fail(e, 'Sync failed')
    }
  }, [user, flush, setSyncStatus, markSynced, fail])


  const pull = useCallback(async () => {
    if (!user) return
    setSyncStatus('syncing')
    try {
      const remote = await pullAll(user.id)
      const state = useAppStore.getState()
      if (!state.outboxSeeded) state.setOutbox([...seedOutbox(state, remote), ...state.outbox], true)
      const now = useAppStore.getState()
      now.restoreFromRemote(mergeRemote(now, now.outbox, remote))
      if (await flush()) {
        markSynced()
        void analytics.flush()
      } else {
        setSyncStatus('error', "Some changes haven't reached your account yet. They'll be sent when you're back online.")
      }
    } catch (e: unknown) {
      fail(e, 'Restore failed')
    }
  }, [user, flush, setSyncStatus, markSynced, fail])

  return { syncNow: pushPending, pull, isConfigured: !!user }
}
