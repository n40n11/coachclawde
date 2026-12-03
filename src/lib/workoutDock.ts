export interface DockInputs {
  resting: boolean
  onSession: boolean
  minimised: boolean
}

export function dockVisible({ resting, onSession, minimised }: DockInputs): boolean {
  return resting && (!onSession || minimised)
}

export interface RestExpiry {
  sessionId: string
  nextExerciseId?: string
  endedAt: number
}

export const REOPEN_WINDOW_MS = 10 * 60_000

export function sessionPath(sessionId: string, exerciseId?: string): string {
  const base = `/session/${encodeURIComponent(sessionId)}`
  return exerciseId ? `${base}/next/${encodeURIComponent(exerciseId)}` : base
}

export function reopenRoute(expiry: RestExpiry, pathname: string, now: number): { to: string; replace: boolean } | null {
  if (now - expiry.endedAt > REOPEN_WINDOW_MS) return null
  const here = sessionPath(expiry.sessionId)
  const open = pathname === here || pathname.startsWith(`${here}/`)
  return { to: sessionPath(expiry.sessionId, expiry.nextExerciseId), replace: open }
}

export function createReopenQueue() {
  let pending: RestExpiry | null = null
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((l) => l())
  return {
    expired(expiry: RestExpiry) {
      pending = expiry
      emit()
    },
    take(): RestExpiry | null {
      const p = pending
      pending = null
      return p
    },
    clear(sessionId?: string) {
      if (!pending || (sessionId && pending.sessionId !== sessionId)) return
      pending = null
      emit()
    },
    peek: () => pending,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}

export type ReopenQueue = ReturnType<typeof createReopenQueue>
