import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pushOnChange } from './pushOnChange'
import { recordChange, type OutboxEntry } from './outbox'

/** The store's outbox and its subscribers, with the push counted. Offline, each push fails. */
function app({ offline = false } = {}) {
  let outbox: OutboxEntry[] = []
  const listeners = new Set<(next: OutboxEntry[], prev: OutboxEntry[]) => void>()
  const setOutbox = (next: OutboxEntry[]) => {
    const prev = outbox
    outbox = next
    listeners.forEach((l) => l(next, prev))
  }
  const pushes = { count: 0 }
  const stop = pushOnChange({
    subscribe: (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    push: async () => {
      pushes.count++
      // Through: the outbox empties. Failed: nothing is cleared (the store still sets a new list).
      setOutbox(offline ? [...outbox] : [])
    },
    delayMs: 1000,
  })
  const change = (id: string) => setOutbox(recordChange(outbox, 'sessions', id, 'upsert'))
  return { pushes, change, stop, outbox: () => outbox }
}

describe('pushOnChange', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('pushes a change shortly after a screen makes it, without the screen asking', async () => {
    const a = app()
    a.change('w1')
    await vi.advanceTimersByTimeAsync(1000)
    expect(a.pushes.count).toBe(1)
    expect(a.outbox()).toEqual([])
  })

  it('sends a burst of taps as one push', async () => {
    const a = app()
    for (let i = 0; i < 5; i++) {
      a.change('w1')
      await vi.advanceTimersByTimeAsync(300)
    }
    await vi.advanceTimersByTimeAsync(1000)
    expect(a.pushes.count).toBe(1)
  })

  it('doesn’t push again when a failed push leaves the outbox as it was', async () => {
    const a = app({ offline: true })
    a.change('w1')
    await vi.advanceTimersByTimeAsync(5000)
    expect(a.pushes.count).toBe(1)
    expect(a.outbox()).toHaveLength(1)
  })

  it('stops pushing after sign-out', async () => {
    const a = app()
    a.change('w1')
    a.stop()
    await vi.advanceTimersByTimeAsync(5000)
    expect(a.pushes.count).toBe(0)
  })
})
