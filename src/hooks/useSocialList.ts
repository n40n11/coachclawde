import { useEffect, useState } from 'react'
import { getSocialList, readSocialList, SOCIAL_LIST_SAVED, type SocialList } from '../lib/socialCache'

export function useSocialList(kind: SocialList, userId?: string) {
  const [snapshot, setSnapshot] = useState(() => readSocialList(kind, userId))
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!userId) return
    let sequence = 0
    const load = (force = false) => {
      const token = ++sequence
      void getSocialList(kind, userId, force).then(next => {
        if (token === sequence) { setSnapshot(next); setFailed(false) }
      }, () => { if (token === sequence) setFailed(true) })
    }
    const visible = () => { if (document.visibilityState === 'visible') load() }
    const changed = () => {
      const cached = readSocialList(kind, userId)
      if (cached) setSnapshot(cached)
      load(true)
    }
    const saved = () => {
      const cached = readSocialList(kind, userId)
      if (cached) setSnapshot(cached)
    }
    load(attempt > 0)
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('friends-changed', changed)
    window.addEventListener(SOCIAL_LIST_SAVED, saved)
    const timer = kind === 'notifications' ? window.setInterval(visible, 60_000) : undefined
    return () => {
      sequence++
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('friends-changed', changed)
      window.removeEventListener(SOCIAL_LIST_SAVED, saved)
    }
  }, [kind, userId, attempt])
  return { rows: snapshot?.userId === userId ? snapshot?.rows : undefined, failed, retry: () => setAttempt(n => n + 1) }
}
