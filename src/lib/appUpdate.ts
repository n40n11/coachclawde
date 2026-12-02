import { registerSW } from 'virtual:pwa-register'


const CHECK_EVERY_MS = 30 * 60 * 1000
const MIN_GAP_MS = 60 * 1000

let pending = false
let lastCheck = 0

const UNSAFE_PATHS = ['/session/', '/onboarding']

function isSafeToReload(): boolean {
  if (UNSAFE_PATHS.some((p) => location.pathname.startsWith(p))) return false
  if (document.visibilityState === 'hidden') return true
  const el = document.activeElement
  if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return false
  return true
}

export function applyPendingUpdate(): void {
  if (pending && isSafeToReload()) {
    pending = false
    window.location.reload()
  }
}

export function startUpdateChecks(): void {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return

  registerSW({
    immediate: true,
    onNeedReload() {
      pending = true
      applyPendingUpdate()
    },
    onRegisteredSW(swUrl, registration) {
      if (!registration) return
      const check = async () => {
        const now = Date.now()
        if (now - lastCheck < MIN_GAP_MS || !navigator.onLine || registration.installing) return
        lastCheck = now
        try {
          const res = await fetch(swUrl, { cache: 'no-store', headers: { 'cache-control': 'no-cache' } })
          if (res.status === 200) await registration.update()
        } catch {
        }
      }
      setInterval(check, CHECK_EVERY_MS)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void check()
        else applyPendingUpdate()
      })
      window.addEventListener('online', () => void check())
    },
  })
}
