import { describe, expect, it, vi } from 'vitest'
import { createHeadbandCache, LOCAL_ACCOUNT_ID, type HeadbandBackend } from './headbandCache'

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    data,
  }
}

function backend(rows: Record<string, unknown> = {}): HeadbandBackend & { saved: [string, string][]; loads: string[][] } {
  const saved: [string, string][] = []
  const loads: string[][] = []
  return {
    saved,
    loads,
    load: vi.fn(async (ids: string[]) => {
      loads.push(ids)
      return Object.fromEntries(ids.map((id) => [id, rows[id] ?? null]))
    }),
    save: vi.fn(async (id: string, headband: string) => {
      saved.push([id, headband])
      rows[id] = headband
    }),
  }
}

const now = (run: () => void) => run()
const settle = () => new Promise((r) => setTimeout(r, 0))

describe('headband cache', () => {
  it('shows the classic headband until an athlete has chosen one', () => {
    const cache = createHeadbandCache({ backend: null })
    expect(cache.get('a')).toBe('classic')
  })

  it("shows a friend the colour another account chose", async () => {
    const server = backend()
    const mine = createHeadbandCache({ backend: server, schedule: now })
    await mine.choose('athlete-a', 'green')
    const friends = createHeadbandCache({ backend: server, schedule: now })
    friends.request('athlete-a')
    await settle()
    expect(friends.get('athlete-a')).toBe('green')
  })

  it('reads several accounts in one request', async () => {
    const server = backend({ a: 'red', b: 'blue' })
    const calls: (() => void)[] = []
    const cache = createHeadbandCache({ backend: server, schedule: (run) => calls.push(run) })
    cache.request('a')
    cache.request('b')
    cache.request('a')
    calls.forEach((run) => run())
    await settle()
    expect(server.loads).toEqual([['a', 'b']])
    expect([cache.get('a'), cache.get('b')]).toEqual(['red', 'blue'])
  })

  it('tells listeners when a colour arrives', async () => {
    const cache = createHeadbandCache({ backend: backend({ a: 'pink' }), schedule: now })
    const listener = vi.fn()
    cache.subscribe(listener)
    cache.request('a')
    await settle()
    expect(listener).toHaveBeenCalled()
  })

  it('remembers colours on the device so lists draw them before the network answers', async () => {
    const storage = memoryStorage()
    const first = createHeadbandCache({ backend: backend({ a: 'yellow' }), storage, storageKey: 'k', schedule: now })
    first.request('a')
    await settle()
    const offline = createHeadbandCache({ backend: null, storage, storageKey: 'k' })
    expect(offline.get('a')).toBe('yellow')
  })

  it('keeps the choice on the device without an account', async () => {
    const storage = memoryStorage()
    const cache = createHeadbandCache({ backend: null, storage, storageKey: 'k' })
    await cache.choose(LOCAL_ACCOUNT_ID, 'purple')
    expect(createHeadbandCache({ backend: null, storage, storageKey: 'k' }).get(LOCAL_ACCOUNT_ID)).toBe('purple')
  })

  it('puts the old colour back when saving fails', async () => {
    const server = backend({ a: 'red' })
    const cache = createHeadbandCache({ backend: server, schedule: now })
    cache.request('a')
    await settle()
    vi.mocked(server.save).mockRejectedValueOnce(new Error('offline'))
    await expect(cache.choose('a', 'blue')).rejects.toThrow('offline')
    expect(cache.get('a')).toBe('red')
  })

  it('reads a colour this app version does not know as classic', async () => {
    const cache = createHeadbandCache({ backend: backend({ a: 'ultraviolet' }), schedule: now })
    cache.request('a')
    await settle()
    expect(cache.get('a')).toBe('classic')
  })

  it('ignores corrupt cached data', () => {
    const storage = memoryStorage({ k: '{not json' })
    expect(createHeadbandCache({ backend: null, storage, storageKey: 'k' }).get('a')).toBe('classic')
  })
})
