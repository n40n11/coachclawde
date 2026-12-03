import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { useAuth } from '../auth/AuthProvider'
import type { HeadbandId } from '../lib/avatarArt'
import { LOCAL_ACCOUNT_ID } from '../lib/headbandCache'
import { headbands } from '../lib/headbands'

export function useHeadband(accountId: string | null): HeadbandId {
  const id = accountId ?? LOCAL_ACCOUNT_ID
  useEffect(() => {
    if (accountId) headbands.request(accountId)
  }, [accountId])
  return useSyncExternalStore(headbands.subscribe, () => headbands.get(id))
}

export function useOwnAccountId(): string {
  return useAuth().user?.id ?? LOCAL_ACCOUNT_ID
}

export function useOwnHeadband(): [HeadbandId, (headband: HeadbandId) => Promise<void>] {
  const accountId = useOwnAccountId()
  const headband = useHeadband(accountId)
  const choose = useCallback((next: HeadbandId) => headbands.choose(accountId, next), [accountId])
  return [headband, choose]
}
