import { DEFAULT_HEADBAND, isHeadbandId, readHeadband, type HeadbandId } from './avatarArt'

export const LOCAL_ACCOUNT_ID = 'local'

export interface HeadbandBackend {
  load: (accountIds: string[]) => Promise<Record<string, unknown>>
  save: (accountId: string, headband: HeadbandId) => Promise<void>
}

type CacheStorage = Pick<Storage, 'getItem' | 'setItem'>

export interface HeadbandCache {
  get: (accountId: string) => HeadbandId
  request: (accountId: string) => void
  choose: (accountId: string, headband: HeadbandId) => Promise<void>
  subscribe: (listener: () => void) => () => void
}

export function createHeadbandCache(options: {
  backend: HeadbandBackend | null
  storage?: CacheStorage | null
  storageKey?: string
  schedule?: (run: () => void) => void
}): HeadbandCache {
  const { backend, storage = null, storageKey = 'headbands', schedule = queueMicrotask } = options
  const known = new Map<string, HeadbandId>(readStored(storage, storageKey))
  const requested = new Set<string>()
  const queued = new Set<string>()
  const choosing = new Set<string>()
  const listeners = new Set<() => void>()
  let flushScheduled = false

  function notify() {
    for (const listener of listeners) listener()
  }

  function persist() {
    try {
      storage?.setItem(storageKey, JSON.stringify(Object.fromEntries(known)))
    } catch {
    }
  }

  function remember(accountId: string, headband: HeadbandId) {
    if (known.get(accountId) === headband) return false
    known.set(accountId, headband)
    return true
  }

  async function flush() {
    flushScheduled = false
    const ids = [...queued]
    queued.clear()
    if (!backend || ids.length === 0) return
    let rows: Record<string, unknown>
    try {
      rows = await backend.load(ids)
    } catch {
      for (const id of ids) requested.delete(id)
      return
    }
    let changed = false
    for (const id of ids) {
      if (choosing.has(id)) continue
      if (remember(id, readHeadband(rows[id]))) changed = true
    }
    if (changed) {
      persist()
      notify()
    }
  }

  return {
    get(accountId) {
      return known.get(accountId) ?? DEFAULT_HEADBAND
    },
    request(accountId) {
      if (!backend || accountId === LOCAL_ACCOUNT_ID || requested.has(accountId)) return
      requested.add(accountId)
      queued.add(accountId)
      if (!flushScheduled) {
        flushScheduled = true
        schedule(() => void flush())
      }
    },
    async choose(accountId, headband) {
      const previous = known.get(accountId)
      choosing.add(accountId)
      remember(accountId, headband)
      persist()
      notify()
      try {
        if (backend && accountId !== LOCAL_ACCOUNT_ID) await backend.save(accountId, headband)
      } catch (e) {
        if (known.get(accountId) === headband) {
          if (previous) known.set(accountId, previous)
          else known.delete(accountId)
          persist()
          notify()
        }
        throw e
      } finally {
        choosing.delete(accountId)
        requested.add(accountId)
      }
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

function readStored(storage: CacheStorage | null, key: string): [string, HeadbandId][] {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(key) ?? 'null')
    if (!parsed || typeof parsed !== 'object') return []
    return Object.entries(parsed).filter((entry): entry is [string, HeadbandId] => isHeadbandId(entry[1]))
  } catch {
    return []
  }
}
