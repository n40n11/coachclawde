import { lazy, type ComponentType } from 'react'

export function lazyPage<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  return lazy(() => load().then((m) => ({ default: m[name] }), reloadIntoNewVersion))
}

const RELOADED_AT = 'coach-clawde-chunk-reload'
const RETRY_GAP_MS = 10_000

function reloadIntoNewVersion(error: unknown): Promise<never> {
  let last = 0
  try {
    last = Number(sessionStorage.getItem(RELOADED_AT)) || 0
  } catch {
  }
  if (navigator.onLine && Date.now() - last > RETRY_GAP_MS) {
    try {
      sessionStorage.setItem(RELOADED_AT, String(Date.now()))
    } catch {
    }
    window.location.reload()
    return new Promise<never>(() => {})
  }
  return Promise.reject(error)
}
