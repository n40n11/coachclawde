import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

const migration = (name: string) => readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8')

const NEW_USER = '00000000-0000-4000-8000-0000000000c1'
const API_ROLES = ['anon', 'authenticated', 'public'] as const

const RLS_AUTO_ENABLE = `
  create function public.rls_auto_enable() returns event_trigger
  language plpgsql security definer set search_path to 'pg_catalog' as $$
  declare cmd record;
  begin
    for cmd in select * from pg_event_trigger_ddl_commands()
      where command_tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
        and object_type in ('table', 'partitioned table')
    loop
      if cmd.schema_name = 'public' then
        execute format('alter table if exists %s enable row level security', cmd.object_identity);
      end if;
    end loop;
  end;
  $$;
  create event trigger ensure_rls on ddl_command_end execute function public.rls_auto_enable();
`

async function supabaseLike({ withRlsAutoEnable }: { withRlsAutoEnable: boolean }) {
  const db = new PGlite()
  await db.exec(`
    create schema auth;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb not null default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role anon;
    create role authenticated;
    create role supabase_auth_admin;
    grant usage on schema auth to supabase_auth_admin;
    grant insert on auth.users to supabase_auth_admin;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
  `)
  if (withRlsAutoEnable) await db.exec(RLS_AUTO_ENABLE)
  await db.exec(migration('0001_init.sql'))
  await db.exec(migration('0002_onboarding.sql'))
  await db.exec(migration('0003_fix_new_user_onboarding.sql'))
  await db.exec(migration('0009_lock_down_definer_functions.sql'))
  return db
}

async function canExecute(db: PGlite, role: string, fn: string) {
  const { rows } = await db.query<{ ok: boolean }>(
    `select has_function_privilege($1, $2, 'execute') as ok`,
    [role, fn],
  )
  return rows[0].ok
}

let db: PGlite

beforeAll(async () => {
  db = await supabaseLike({ withRlsAutoEnable: true })
}, 30_000)

describe('SECURITY DEFINER functions behind the API', () => {
  it.each(API_ROLES)('stops %s calling handle_new_user through the API', async (role) => {
    expect(await canExecute(db, role, 'public.handle_new_user()')).toBe(false)
  })

  it.each(API_ROLES)('stops %s calling rls_auto_enable through the API', async (role) => {
    expect(await canExecute(db, role, 'public.rls_auto_enable()')).toBe(false)
  })

  it('still gives a brand-new account a profile to onboard', async () => {
    await db.exec('set role supabase_auth_admin')
    try {
      await db.query('insert into auth.users (id) values ($1)', [NEW_USER])
    } finally {
      await db.exec('reset role')
    }
    const { rows } = await db.query<{ onboarded: boolean }>('select onboarded from public.profiles where id = $1', [NEW_USER])
    expect(rows).toEqual([{ onboarded: false }])
  })

  it('still turns on row level security for a new table in public', async () => {
    await db.exec('create table public.after_lockdown (id int)')
    const { rows } = await db.query<{ rls: boolean }>(
      `select relrowsecurity as rls from pg_class where oid = 'public.after_lockdown'::regclass`,
    )
    expect(rows).toEqual([{ rls: true }])
  })

  it('applies to a database that never had rls_auto_enable', async () => {
    const bare = await supabaseLike({ withRlsAutoEnable: false })
    expect(await canExecute(bare, 'anon', 'public.handle_new_user()')).toBe(false)
  }, 30_000)
})
