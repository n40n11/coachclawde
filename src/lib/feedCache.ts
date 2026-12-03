import { STORAGE_KEYS } from './storageKeys'
import type { WorkoutPost } from './workoutFeed'

export const FEED_REFRESH_MS = 5 * 60_000

export interface FeedCache {
  userId: string
  fetchedAt: number
  posts: WorkoutPost[]
}

export function parseFeedCache(raw: string | null, userId: string): FeedCache | null {
  if (!raw) return null
  try {
    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null) return null
    const { userId: owner, fetchedAt, posts } = value as Partial<FeedCache>
    if (owner !== userId || typeof fetchedAt !== 'number' || !Array.isArray(posts)) return null
    return { userId, fetchedAt, posts }
  } catch {
    return null
  }
}

export function feedNeedsRefresh(cache: Pick<FeedCache, 'fetchedAt'> | null, now: number): boolean {
  if (!cache) return true
  const age = now - cache.fetchedAt
  return age < 0 || age >= FEED_REFRESH_MS
}

export function readFeedCache(userId: string): FeedCache | null {
  try {
    return parseFeedCache(localStorage.getItem(STORAGE_KEYS.feed), userId)
  } catch {
    return null
  }
}

export function saveFeedCache(cache: FeedCache) {
  try {
    localStorage.setItem(STORAGE_KEYS.feed, JSON.stringify(cache))
  } catch {
  }
}

export function clearFeedCache() {
  try {
    localStorage.removeItem(STORAGE_KEYS.feed)
  } catch {
  }
}
