import { describe, expect, it } from 'vitest'
import { FEED_REFRESH_MS, feedNeedsRefresh, parseFeedCache, type FeedCache } from './feedCache'
import type { WorkoutPost } from './workoutFeed'

const post: WorkoutPost = {
  author_id: 'friend',
  session_id: 'upper-a',
  author_name: 'Sam',
  title: 'Upper A',
  caption: '',
  duration_seconds: 3000,
  created_at: '2026-12-01T10:00:00.000Z',
  worked_out_with: '',
  tagged_friends: [],
}

const cache: FeedCache = { userId: 'me', fetchedAt: 1_000_000, posts: [post] }

describe('parseFeedCache', () => {
  it('reads back the posts saved for the signed-in athlete', () => {
    expect(parseFeedCache(JSON.stringify(cache), 'me')).toEqual(cache)
  })

  it('ignores a feed saved for a different account on this device', () => {
    expect(parseFeedCache(JSON.stringify(cache), 'someone-else')).toBeNull()
  })

  it('ignores a missing or unreadable saved feed', () => {
    expect(parseFeedCache(null, 'me')).toBeNull()
    expect(parseFeedCache('{not json', 'me')).toBeNull()
    expect(parseFeedCache(JSON.stringify({ userId: 'me', fetchedAt: 'soon', posts: [] }), 'me')).toBeNull()
  })
})

describe('feedNeedsRefresh', () => {
  it('fetches the feed when nothing is saved on the device', () => {
    expect(feedNeedsRefresh(null, 1_000_000)).toBe(true)
  })

  it('shows the saved feed without fetching while it is recent', () => {
    expect(feedNeedsRefresh(cache, cache.fetchedAt + FEED_REFRESH_MS - 1)).toBe(false)
  })

  it('fetches again once the saved feed is older than the refresh interval', () => {
    expect(feedNeedsRefresh(cache, cache.fetchedAt + FEED_REFRESH_MS)).toBe(true)
  })

  it('fetches again when the device clock is behind the saved time', () => {
    expect(feedNeedsRefresh(cache, cache.fetchedAt - 1)).toBe(true)
  })
})
