/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_ANON_KEY: string
  readonly VITE_ENABLE_MAGIC_LINK: string
  readonly VITE_BETA_FEEDBACK_URL: string
  readonly VITE_DEMO_DATA: string
  readonly VITE_ANIMATION_LAB: string
  readonly VITE_STRENGTH_ENGINE: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare const __APP_VERSION__: string
