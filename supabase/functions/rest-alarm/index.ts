import { handle, type Config } from './handler.ts'

function serviceKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacy) return legacy
  try {
    return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? ''
  } catch {
    return ''
  }
}

const env = (name: string) => Deno.env.get(name)?.trim() || undefined
const publicKey = env('VAPID_PUBLIC_KEY')
const privateKey = env('VAPID_PRIVATE_KEY')
const subject = env('VAPID_SUBJECT')

const config: Config = {
  supabaseUrl: Deno.env.get('SUPABASE_URL') ?? '',
  serviceKey: serviceKey(),
  vapid: publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null,
  tickSecret: Deno.env.get('REST_ALARM_TICK_SECRET') ?? '',
}

Deno.serve((req) => handle(req, config))
