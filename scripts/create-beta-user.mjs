import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Missing env. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.')
  process.exit(1)
}

const argv = process.argv.slice(2)
let sharedPassword = null
let reset = false
const emails = []

for (let i = 0; i < argv.length; i++) {
  const arg = argv[i]
  if (arg === '--password') {
    sharedPassword = argv[++i]
    if (!sharedPassword) {
      console.error('--password needs a value.')
      process.exit(1)
    }
  } else if (arg === '--reset') {
    reset = true
  } else if (arg.startsWith('--')) {
    console.error(`Unknown option: ${arg}`)
    process.exit(1)
  } else {
    emails.push(arg)
  }
}

if (emails.length === 0) {
  console.error('No emails given.\n\nUsage: node scripts/create-beta-user.mjs alice@example.com [bob@example.com ...]')
  process.exit(1)
}

const invalid = emails.filter((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))
if (invalid.length) {
  console.error(`Not valid email addresses: ${invalid.join(', ')}`)
  process.exit(1)
}

function generatePassword() {
  return randomBytes(9).toString('base64url')
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
})

async function findUserByEmail(email) {
  const target = email.toLowerCase()
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    const hit = data.users.find((u) => u.email?.toLowerCase() === target)
    if (hit) return hit
    if (data.users.length < 200) return null
  }
}

async function ensureOnboardingPending(userId) {
  const { error } = await supabase
    .from('profiles')
    .update({ onboarded: false })
    .eq('id', userId)
  if (error) throw new Error(`profile row: ${error.message}`)
}

async function main() {
  const results = []

  for (const email of emails) {
    const password = sharedPassword ?? generatePassword()
    try {
      const existing = await findUserByEmail(email)

      if (existing && !reset) {
        results.push({ email, status: 'exists — skipped', password: '(unchanged)' })
        continue
      }

      if (existing) {
        const { error } = await supabase.auth.admin.updateUserById(existing.id, { password })
        if (error) throw error
        await ensureOnboardingPending(existing.id)
        results.push({ email, status: 'password reset', password })
        continue
      }

      const { data, error } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      })
      if (error) throw error
      await ensureOnboardingPending(data.user.id)
      results.push({ email, status: 'created', password })
    } catch (e) {
      results.push({ email, status: `FAILED — ${e.message ?? e}`, password: '—' })
    }
  }

  console.log('\nBeta accounts\n')
  const pad = Math.max(...results.map((r) => r.email.length), 5)
  for (const r of results) {
    console.log(`  ${r.email.padEnd(pad)}  ${r.password.padEnd(14)}  ${r.status}`)
  }

  const failed = results.filter((r) => r.status.startsWith('FAILED'))
  console.log(
    `\n${results.length - failed.length}/${results.length} ready.` +
      ' Send each tester their email + password — they sign in on the login screen.'
  )
  console.log('Passwords are shown only here. Copy them now.\n')

  if (failed.length) process.exit(1)
}

main().catch((e) => {
  console.error('Failed:', e.message ?? e)
  process.exit(1)
})
