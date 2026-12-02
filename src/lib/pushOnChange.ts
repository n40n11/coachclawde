import type { OutboxEntry } from './outbox'

/**
 * Pushes changes without the screen that made them asking (#37). Every store
 * action records its change in the outbox (lib/outbox); this watches the
 * outbox and pushes shortly after a new change appears, so pages only change
 * the store and never call sync. A burst of taps (typing a weight, toggling
 * program options) goes up as one push.
 *
 * Only a new or newer entry counts: a push that clears the outbox, or fails
 * and leaves it as it was, doesn't start another (retries are lib/retryPending).
 */
export interface PushOnChangeDeps {
  /** Calls back with the outbox after each store change and the one before (useAppStore.subscribe). */
  subscribe: (onChange: (next: OutboxEntry[], prev: OutboxEntry[]) => void) => () => void
  /** Pushes the outbox (useAutoSync's `syncNow`). */
  push: () => Promise<void>
  /** How long after the last change to push. */
  delayMs?: number
}

/** Starts watching; returns a function that stops it (on sign-out). */
export function pushOnChange({ subscribe, push, delayMs = 1000 }: PushOnChangeDeps): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const stopWatching = subscribe((next, prev) => {
    if (!next.some((e) => !prev.some((p) => p.collection === e.collection && p.id === e.id && p.seq === e.seq))) return
    clearTimeout(timer)
    timer = setTimeout(() => void push().catch(() => {}), delayMs)
  })
  return () => {
    clearTimeout(timer)
    stopWatching()
  }
}
