import { describe, expect, it } from 'vitest'
import { createAnalytics, type AnalyticsEvent, type AnalyticsRow } from './analytics'

function setup(sendImpl?: (rows: AnalyticsRow[]) => Promise<void>) {
  let queue: AnalyticsEvent[] = []
  const sent: AnalyticsRow[][] = []
  const analytics = createAnalytics({
    load: () => queue,
    save: (q) => {
      queue = q
    },
    send: sendImpl ?? (async (rows) => {
      sent.push(rows)
    }),
  })
  return { analytics, sent, queue: () => queue }
}

const at = new Date('2026-12-02T09:00:00.000Z')

describe('analytics', () => {
  it('records nothing for an athlete who has not joined the pilot', () => {
    const { analytics } = setup()
    analytics.record(undefined, 'workout_completed', at)
    expect(analytics.pending()).toBe(0)
  })

  it('sends only the participant id, event type and timestamp', async () => {
    const { analytics, sent } = setup()
    analytics.record('p1', 'plan_imported', at)
    await analytics.flush()
    expect(sent).toEqual([[{ participant_id: 'p1', event_type: 'plan_imported', occurred_at: '2026-12-02T09:00:00.000Z' }]])
    expect(analytics.pending()).toBe(0)
  })

  it('keeps events queued while offline and sends them on the next flush', async () => {
    let online = false
    const sent: AnalyticsRow[][] = []
    const { analytics } = setup(async (rows) => {
      if (!online) throw new Error('offline')
      sent.push(rows)
    })
    analytics.record('p1', 'workout_completed', at)
    await analytics.flush()
    expect(analytics.pending()).toBe(1)
    online = true
    await analytics.flush()
    expect(sent).toHaveLength(1)
    expect(analytics.pending()).toBe(0)
  })

  it('queues the same event only once when it is recorded twice', async () => {
    const { analytics, sent } = setup()
    analytics.record('p1', 'plan_prompt_copied', at)
    analytics.record('p1', 'plan_prompt_copied', at)
    await analytics.flush()
    expect(sent[0]).toHaveLength(1)
  })

  it('keeps an event recorded while a send is in flight for the next flush', async () => {
    let release: () => void = () => {}
    const sent: AnalyticsRow[][] = []
    const { analytics } = setup((rows) => {
      sent.push(rows)
      return sent.length === 1 ? new Promise<void>((r) => (release = r)) : Promise.resolve()
    })
    analytics.record('p1', 'plan_imported', at)
    const first = analytics.flush()
    analytics.record('p1', 'workout_completed', at)
    release()
    await first
    expect(analytics.pending()).toBe(1)
    await analytics.flush()
    expect(sent[1].map((r) => r.event_type)).toEqual(['workout_completed'])
  })

  it('drops queued events of a participant who leaves the pilot', () => {
    const { analytics } = setup()
    analytics.record('p1', 'plan_imported', at)
    analytics.record('p2', 'plan_imported', at)
    analytics.forget('p1')
    expect(analytics.pending()).toBe(1)
  })
})
