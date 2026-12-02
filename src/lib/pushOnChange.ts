import type { OutboxEntry } from './outbox'

export interface PushOnChangeDeps {
  subscribe: (onChange: (next: OutboxEntry[], prev: OutboxEntry[]) => void) => () => void
  push: () => Promise<void>
  delayMs?: number
}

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
