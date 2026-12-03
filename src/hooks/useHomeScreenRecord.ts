import { useEffect } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { getDeviceShape } from '../lib/deviceShape'
import { HOME_SCREEN_FLAG, homeScreenContext, needsHomeScreenRecord } from '../lib/homeScreen'
import { supabase } from '../lib/supabase'

export function useHomeScreenRecord() {
  const { user } = useAuth()
  const metadata = user?.user_metadata
  useEffect(() => {
    if (!supabase || !metadata) return
    if (!needsHomeScreenRecord(homeScreenContext(metadata, getDeviceShape().standalone))) return
    void supabase.auth.updateUser({ data: { [HOME_SCREEN_FLAG]: true } }).catch(() => {})
  }, [metadata])
}
