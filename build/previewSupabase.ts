export function previewSupabase(env: Record<string, string | undefined>): { url: string; key: string } | null {
  if (env.VERCEL_ENV !== 'preview' || env.VITE_DEMO_DATA === 'true') return null

  const url = env.AUTH_PREVIEW_SUPABASE_URL?.trim()
  const key = env.AUTH_PREVIEW_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (url === undefined && key === undefined) return null
  if (!url || !key) {
    throw new Error('Set both AUTH_PREVIEW_SUPABASE_URL and AUTH_PREVIEW_SUPABASE_PUBLISHABLE_KEY.')
  }
  if (URL.parse(url)?.protocol !== 'https:') throw new Error('The preview Supabase URL must be an HTTPS URL.')
  if (!key.startsWith('sb_publishable_')) throw new Error('Use a Supabase publishable key for the preview.')
  return { url, key }
}
