import { createAnalytics, type AnalyticsEvent, type AnalyticsEventType, type AnalyticsRow } from './analytics'
import { STORAGE_KEYS } from './storageKeys'
import { supabase } from './supabase'
import { useAppStore } from '../store/useAppStore'

function load(): AnalyticsEvent[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEYS.analytics) ?? '[]')
    return Array.isArray(parsed) ? (parsed as AnalyticsEvent[]) : []
  } catch {
    return []
  }
}

function save(queue: AnalyticsEvent[]) {
  try {
    if (queue.length) localStorage.setItem(STORAGE_KEYS.analytics, JSON.stringify(queue))
    else localStorage.removeItem(STORAGE_KEYS.analytics)
  } catch {
  }
}

async function send(rows: AnalyticsRow[]) {
  if (!supabase) throw new Error('Supabase is not configured')
  const { error } = await supabase
    .from('analytics_events')
    .upsert(rows, { onConflict: 'participant_id,event_type,occurred_at', ignoreDuplicates: true })
  if (error) throw new Error(error.message)
}

export const analytics = createAnalytics({ load, save, send })

export function track(type: AnalyticsEventType) {
  if (!supabase) return
  const { profile, outbox } = useAppStore.getState()
  analytics.record(profile.pilotParticipantId, type, new Date())
  if (!outbox.length) void analytics.flush()
}
