import type { HeadbandId } from './avatarArt'
import { createHeadbandCache, type HeadbandBackend } from './headbandCache'
import { STORAGE_KEYS } from './storageKeys'
import { supabase } from './supabase'

const MAX_IDS_PER_READ = 200

function supabaseBackend(): HeadbandBackend | null {
  const client = supabase
  if (!client) return null
  return {
    async load(accountIds) {
      const result: Record<string, unknown> = {}
      for (let i = 0; i < accountIds.length; i += MAX_IDS_PER_READ) {
        const { data, error } = await client.rpc('athlete_headbands', {
          targets: accountIds.slice(i, i + MAX_IDS_PER_READ),
        })
        if (error) throw new Error('Could not load headband colours.')
        for (const row of (data ?? []) as { id: string; headband: string | null }[]) result[row.id] = row.headband
      }
      return result
    },
    async save(accountId: string, headband: HeadbandId) {
      const { error } = await client.from('profiles').update({ headband }).eq('id', accountId)
      if (error) throw new Error('Could not save your headband colour. Please try again.')
    },
  }
}

function browserStorage() {
  try {
    return localStorage
  } catch {
    return null
  }
}

export const headbands = createHeadbandCache({
  backend: supabaseBackend(),
  storage: browserStorage(),
  storageKey: STORAGE_KEYS.headbands,
})
