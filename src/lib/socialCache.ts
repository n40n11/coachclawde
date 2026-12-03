import { loadAthleteFriends, loadIncomingFriendRequests, type AthleteSummary } from './friends'
import { STORAGE_KEYS } from './storageKeys'
import { feedNeedsRefresh } from './feedCache'

const loaders = { friends: loadAthleteFriends, notifications: loadIncomingFriendRequests }
export type SocialList = keyof typeof loaders
interface Snapshot { userId: string; fetchedAt: number; rows: AthleteSummary[] }
export const SOCIAL_LIST_SAVED = 'social-list-saved'
const pending = new Map<string, Promise<Snapshot>>()

export function readSocialList(kind: SocialList, userId?: string): Snapshot | null {
  try {
    const cache = JSON.parse(localStorage.getItem(STORAGE_KEYS[kind]) ?? 'null')
    if (userId && cache?.userId === userId && Number.isFinite(cache.fetchedAt) && Array.isArray(cache.rows)
      && cache.rows.every((row: AthleteSummary) => typeof row?.id === 'string' && typeof row.name === 'string')) return cache
  } catch {
  }
  return null
}

export function getSocialList(kind: SocialList, userId: string, force = false) {
  const cached = readSocialList(kind, userId)
  if (!force && cached && !feedNeedsRefresh(cached, Date.now())) return Promise.resolve(cached)
  const key = kind + userId
  const current = pending.get(key)
  if (current) return current
  const request = loaders[kind](userId).then(rows => {
    const snapshot = { userId, fetchedAt: Date.now(), rows: rows.map(({ id, name }) => ({ id, name })) }
    if (pending.get(key) === request) {
      try {
        localStorage.setItem(STORAGE_KEYS[kind], JSON.stringify(snapshot))
      } catch {
      }
      window.dispatchEvent(new Event(SOCIAL_LIST_SAVED))
    }
    return snapshot
  }).finally(() => { if (pending.get(key) === request) pending.delete(key) })
  pending.set(key, request)
  return request
}

export function clearSocialCache() {
  pending.clear()
  for (const kind of ['friends', 'notifications'] as const) {
    try {
      localStorage.removeItem(STORAGE_KEYS[kind])
    } catch {
    }
  }
}

export function friendsChanged(response?: { userId: string; sender: string }) {
  pending.clear()
  for (const kind of ['friends', 'notifications'] as const) {
    const cached = readSocialList(kind, response?.userId)
    try {
      if (cached) {
        const rows = kind === 'notifications' ? cached.rows.filter(row => row.id !== response?.sender) : cached.rows
        localStorage.setItem(STORAGE_KEYS[kind], JSON.stringify({ ...cached, rows, fetchedAt: 0 }))
      } else {
        localStorage.removeItem(STORAGE_KEYS[kind])
      }
    } catch {
    }
  }
  window.dispatchEvent(new Event('friends-changed'))
}
