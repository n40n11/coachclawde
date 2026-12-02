/**
 * Retries changes that failed to push (#34). A push from the gym often fails
 * for lack of signal, and the outbox (lib/outbox) keeps the change; this sends
 * it again when the device comes back online and when the app returns to the
 * foreground, without the athlete touching anything. One push at a time, and
 * only when something is waiting and there's a connection.
 *
 * Background sync while the app is closed is out of scope.
 */
export interface RetryDeps {
  win: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>
  doc: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> & { visibilityState: string }
  isOnline: () => boolean
  hasPending: () => boolean
  /** Pushes the outbox (useAutoSync's `sync`). */
  push: () => Promise<void>
}

/** Starts retrying; returns a function that stops it (on sign-out). */
export function retryPendingOnReturn({ win, doc, isOnline, hasPending, push }: RetryDeps): () => void {
  let inFlight = false
  const retry = () => {
    if (inFlight || !isOnline() || !hasPending()) return
    inFlight = true
    void push()
      .catch(() => {})
      .finally(() => {
        inFlight = false
      })
  }
  const onVisible = () => {
    if (doc.visibilityState === 'visible') retry()
  }
  win.addEventListener('online', retry)
  doc.addEventListener('visibilitychange', onVisible)
  return () => {
    win.removeEventListener('online', retry)
    doc.removeEventListener('visibilitychange', onVisible)
  }
}
