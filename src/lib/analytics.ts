export const ANALYTICS_EVENTS = [
  'pilot_enrolled',
  'onboarding_completed',
  'plan_prompt_copied',
  'plan_imported',
  'workout_completed',
  'weekly_checkin_completed',
  'plan_import_failed',
  'feedback_submitted',
] as const

export type AnalyticsEventType = (typeof ANALYTICS_EVENTS)[number]

export interface AnalyticsEvent {
  participantId: string
  type: AnalyticsEventType
  occurredAt: string
}

export interface AnalyticsRow {
  participant_id: string
  event_type: AnalyticsEventType
  occurred_at: string
}

export interface AnalyticsDeps {
  load: () => AnalyticsEvent[]
  save: (queue: AnalyticsEvent[]) => void
  send: (rows: AnalyticsRow[]) => Promise<void>
}

export function toRow(e: AnalyticsEvent): AnalyticsRow {
  return { participant_id: e.participantId, event_type: e.type, occurred_at: e.occurredAt }
}

const same = (a: AnalyticsEvent, b: AnalyticsEvent) =>
  a.participantId === b.participantId && a.type === b.type && a.occurredAt === b.occurredAt

export function createAnalytics({ load, save, send }: AnalyticsDeps) {
  let inFlight: Promise<void> | null = null

  async function sendQueued() {
    const batch = load()
    if (!batch.length) return
    try {
      await send(batch.map(toRow))
    } catch {
      return
    }
    save(load().filter((e) => !batch.some((b) => same(b, e))))
  }

  return {
    record(participantId: string | undefined, type: AnalyticsEventType, at: Date) {
      if (!participantId) return
      const event: AnalyticsEvent = { participantId, type, occurredAt: at.toISOString() }
      const queue = load()
      if (!queue.some((e) => same(e, event))) save([...queue, event])
    },
    forget(participantId: string) {
      save(load().filter((e) => e.participantId !== participantId))
    },
    pending: () => load().length,
    flush(): Promise<void> {
      if (!inFlight) inFlight = sendQueued().finally(() => (inFlight = null))
      return inFlight
    },
  }
}
