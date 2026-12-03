import { execFileSync } from 'node:child_process'
import { appendFileSync, readdirSync, readFileSync } from 'node:fs'
import { migrationVersion, pendingMigrations } from './plan.mjs'

const DIR = 'supabase/migrations'
const db = process.env.SUPABASE_DB_URL
if (!db) fail('The SUPABASE_DB_URL secret is not set. See docs/DEPLOYMENT.md → Migrations on merge.')

const psql = (args, input) =>
  execFileSync('psql', [db, '-X', '-v', 'ON_ERROR_STOP=1', ...args], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'inherit'] })

const applied = psql(['-At', '-c', 'select name from supabase_migrations.schema_migrations']).split('\n').filter(Boolean)

let pending
try {
  pending = pendingMigrations(readdirSync(DIR), applied)
} catch (e) {
  fail(e.message)
}

const now = new Date()
const done = []
for (const [i, file] of pending.entries()) {
  const name = file.slice(0, -4)
  if (process.env.DRY_RUN === 'true') {
    done.push(`${name} (dry run, not applied)`)
    continue
  }
  const sql = readFileSync(`${DIR}/${file}`, 'utf8')
  const record =
    '\n;\ninsert into supabase_migrations.schema_migrations (version, name, statements) ' +
    "values (:'cc_version', :'cc_name', array[:'cc_sql']);\n"
  try {
    psql(
      ['--single-transaction', '-q', '-v', `cc_version=${migrationVersion(now, i)}`, '-v', `cc_name=${name}`, '-v', `cc_sql=${sql}`, '-f', '-'],
      sql + record,
    )
  } catch {
    report()
    fail(`${name} failed and was rolled back; nothing after it was applied.`)
  }
  done.push(name)
  console.log(`Applied ${name}`)
}
report()

function report() {
  const summary = ['## Database migrations', '', ...(done.length ? done.map((n) => `- ${n}`) : ['Nothing new to apply.'])].join('\n')
  console.log(summary)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`)
}

function fail(message) {
  console.log(`::error::${message}`)
  process.exit(1)
}
