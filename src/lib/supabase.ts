import { createClient } from '@supabase/supabase-js'
import { readAuthLink } from './authLink'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const isSupabaseConfigured = Boolean(url && anonKey)

export const initialAuthLink = isSupabaseConfigured && typeof window !== 'undefined' ? readAuthLink(window.location.hash) : null

export const supabase = isSupabaseConfigured
  ? createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null
