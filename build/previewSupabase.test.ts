import { expect, it } from 'vitest'
import { previewSupabase } from './previewSupabase'

const url = 'https://account-test.supabase.co'
const key = 'sb_publishable_test'
const preview = {
  VERCEL_ENV: 'preview',
  AUTH_PREVIEW_SUPABASE_URL: url,
  AUTH_PREVIEW_SUPABASE_PUBLISHABLE_KEY: key,
}

it('uses the explicitly configured preview project even when regular Supabase credentials are available', () => {
  expect(previewSupabase({ ...preview, SUPABASE_URL: 'https://other.supabase.co' })).toEqual({ url, key })
  expect(previewSupabase({ VERCEL_ENV: 'preview', SUPABASE_URL: url, SUPABASE_ANON_KEY: key })).toBeNull()
  expect(previewSupabase({ ...preview, VERCEL_ENV: 'production' })).toBeNull()
  expect(previewSupabase({ ...preview, VITE_DEMO_DATA: 'true' })).toBeNull()
})

it('fails a preview build with missing or nonpublishable credentials', () => {
  expect(() => previewSupabase({ ...preview, AUTH_PREVIEW_SUPABASE_URL: '' })).toThrow(/set both/i)
  expect(() => previewSupabase({ ...preview, AUTH_PREVIEW_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_wrong' }))
    .toThrow(/publishable key/i)
})
