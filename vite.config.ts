import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'node:fs'
import { previewSupabase } from './build/previewSupabase'

const APP_VERSION: string = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const pick = (...names: string[]) => {
    for (const n of names) {
      if (env[n]) return env[n]
    }
    return ''
  }
  const accountPreview = previewSupabase(env)
  const DEMO_DATA = pick('VITE_DEMO_DATA') === 'true' || (env.VERCEL_ENV === 'preview' && !accountPreview)
  const SUPABASE_URL = DEMO_DATA
    ? ''
    : (accountPreview?.url ?? pick('VITE_SUPABASE_URL', 'SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL'))
  const SUPABASE_ANON_KEY = DEMO_DATA
    ? ''
    : (accountPreview?.key ?? pick('VITE_SUPABASE_ANON_KEY', 'SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'))

  const ENABLE_MAGIC_LINK = pick('VITE_ENABLE_MAGIC_LINK', 'ENABLE_MAGIC_LINK')

  const BETA_FEEDBACK_URL = pick('VITE_BETA_FEEDBACK_URL', 'BETA_FEEDBACK_URL')

  const STRENGTH_ENGINE = pick('VITE_STRENGTH_ENGINE', 'STRENGTH_ENGINE')

  console.log(
    `[coach-clawde] ${
      DEMO_DATA
        ? 'Preview build — local mode with demo data, no database'
        : SUPABASE_URL && SUPABASE_ANON_KEY
          ? 'Supabase credentials detected — auth enabled'
          : 'Supabase credentials MISSING — app will run in local mode'
    }`,
  )

  return {
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/ },
            { name: 'supabase', test: /node_modules[\\/](@supabase[\\/][^\\/]+|iceberg-js)[\\/]/ },
          ],
        },
      },
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(SUPABASE_URL),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(SUPABASE_ANON_KEY),
    'import.meta.env.VITE_ENABLE_MAGIC_LINK': JSON.stringify(ENABLE_MAGIC_LINK),
    'import.meta.env.VITE_BETA_FEEDBACK_URL': JSON.stringify(BETA_FEEDBACK_URL),
    'import.meta.env.VITE_DEMO_DATA': JSON.stringify(DEMO_DATA ? 'true' : ''),
    'import.meta.env.VITE_ANIMATION_LAB': JSON.stringify(env.VERCEL_ENV === 'preview' || pick('VITE_ANIMATION_LAB') === 'true' ? 'true' : ''),
    'import.meta.env.VITE_STRENGTH_ENGINE': JSON.stringify(STRENGTH_ENGINE),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/*.png'],
      manifest: {
        id: '/',
        name: 'Coach Clawde',
        short_name: 'Coach',
        description: 'AI-powered personal workout tracker',
        theme_color: '#0a0a0a',
        background_color: '#0a0a0a',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        importScripts: ['push-sw.js'],
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\./,
            handler: 'CacheFirst',
            options: { cacheName: 'fonts', expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
          {
            urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/gh\/yuhonas\/free-exercise-db@/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'exercise-guides',
              expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  }
})
