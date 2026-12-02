export interface RetryDeps {
  win: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>
  doc: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> & { visibilityState: string }
  isOnline: () => boolean
  hasPending: () => boolean
  push: () => Promise<void>
}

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
