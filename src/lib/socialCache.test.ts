import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { clearSocialCache, friendsChanged, getSocialList, readSocialList, SOCIAL_LIST_SAVED } from './socialCache'
import { loadAthleteFriends, loadIncomingFriendRequests } from './friends'
import { FEED_REFRESH_MS } from './feedCache'

vi.mock('./friends', () => ({ loadAthleteFriends: vi.fn(), loadIncomingFriendRequests: vi.fn() }))
const sam = { id: 'sam', name: 'Sam' }

beforeEach(() => {
  const storage = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  })
  vi.stubGlobal('window', new EventTarget())
  vi.useFakeTimers()
})

afterEach(() => {
  clearSocialCache()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

it('shares fresh friend reads and retains only the current account’s list across an offline refresh', async () => {
  vi.mocked(loadAthleteFriends).mockResolvedValueOnce([sam]).mockRejectedValueOnce(Error('offline'))
  await Promise.all([getSocialList('friends', 'me'), getSocialList('friends', 'me')])
  expect((await getSocialList('friends', 'me')).rows).toEqual([sam])
  expect(loadAthleteFriends).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(FEED_REFRESH_MS)
  await expect(getSocialList('friends', 'me')).rejects.toThrow('offline')
  expect(readSocialList('friends', 'me')?.rows).toEqual([sam])
  expect(readSocialList('friends', 'other')).toBeNull()
})

it('removes an answered notification from the saved inbox and rechecks the friend list', async () => {
  vi.mocked(loadIncomingFriendRequests).mockResolvedValue([sam])
  vi.mocked(loadAthleteFriends).mockResolvedValueOnce([]).mockResolvedValueOnce([sam])
  await Promise.all([getSocialList('friends', 'me'), getSocialList('notifications', 'me')])
  friendsChanged({ userId: 'me', sender: sam.id })
  expect(readSocialList('notifications', 'me')?.rows).toEqual([])
  expect((await getSocialList('friends', 'me')).rows).toEqual([sam])
})

it('tells every open view when it saves a fresh list, so friend counts agree', async () => {
  vi.mocked(loadAthleteFriends).mockResolvedValue([sam])
  const saved = vi.fn()
  window.addEventListener(SOCIAL_LIST_SAVED, saved)
  await getSocialList('friends', 'me')
  expect(saved).toHaveBeenCalledTimes(1)
  await getSocialList('friends', 'me')
  expect(saved).toHaveBeenCalledTimes(1)
})
