import { existsSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'

const alex = '00000000-0000-4000-8000-00000000000a'
const sam = '00000000-0000-4000-8000-00000000000b'
const jo = '00000000-0000-4000-8000-00000000000c'
const remy = '00000000-0000-4000-8000-00000000000d'
const db = new PGlite()
const migration = new URL('../migrations/0017_faster_queries.sql', import.meta.url)
const OWNER_ONLY = [
  ['profiles', 'profiles are owner-only'],
  ['week_plans', 'week_plans are owner-only'],
  ['logged_sessions', 'logged_sessions are owner-only'],
  ['check_ins', 'check_ins are owner-only'],
  ['analytics_events', 'participants may add their own analytics events'],
] as const

async function signIn(id: string) {
  await db.exec('reset role; set role authenticated')
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id])
}

beforeAll(async () => {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated, anon;
  `)
  for (const file of ['0001_init', '0006_check_ins', '0008_pilot_analytics', '0010_workout_feed', '0011_joint_workouts', '0012_friend_links_and_profiles']) {
    await db.exec(readFileSync(new URL(`../migrations/${file}.sql`, import.meta.url), 'utf8'))
  }
  if (existsSync(migration)) await db.exec(readFileSync(migration, 'utf8'))
}, 30_000)

beforeEach(async () => {
  await db.exec('reset role; delete from auth.users')
  await db.exec(`
    insert into auth.users (id) values ('${alex}'), ('${sam}'), ('${jo}'), ('${remy}');
    insert into public.profiles (id, name) values ('${alex}', 'Alex'), ('${sam}', 'Sam'), ('${jo}', 'Jo'), ('${remy}', 'Remy')
      on conflict (id) do update set name = excluded.name;
    grant select, insert on public.logged_sessions to authenticated;
  `)
})

afterAll(() => db.close())

it('looks up the signed-in athlete once per query, not once per row, on every owner-only table', async () => {
  const { rows } = await db.query<{ tablename: string; policyname: string; rules: string }>(
    `select tablename, policyname, concat_ws(' ', qual, with_check) as rules from pg_policies where schemaname = 'public'`,
  )
  for (const [table, policy] of OWNER_ONLY) {
    const rules = rows.find(row => row.tablename === table && row.policyname === policy)?.rules ?? ''
    expect(rules, `${table}: ${policy}`).toContain('SELECT auth.uid()')
    expect(rules.replaceAll('SELECT auth.uid()', ''), `${table}: ${policy}`).not.toContain('auth.uid()')
  }
})

it('still shows each athlete only their own logged sessions', async () => {
  await db.exec(`
    insert into public.logged_sessions (user_id, id, date, type, status, session) values
      ('${alex}', 'a1', '2026-12-01', 'weights', 'complete', '{}'),
      ('${sam}', 's1', '2026-12-01', 'weights', 'complete', '{}');
  `)
  await signIn(alex)
  const { rows } = await db.query<{ id: string }>('select id from public.logged_sessions')
  expect(rows.map(row => row.id)).toEqual(['a1'])
  await expect(db.exec(`insert into public.logged_sessions (user_id, id, date, type, status, session)
    values ('${sam}', 's2', '2026-12-02', 'weights', 'complete', '{}')`)).rejects.toThrow()
})

it('lists who has asked to be friends, with their names, newest first, in one call', async () => {
  await db.exec(`
    insert into public.friend_requests (from_id, to_id, created_at) values
      ('${sam}', '${alex}', '2026-12-01T10:00:00Z'),
      ('${jo}', '${alex}', '2026-12-02T10:00:00Z'),
      ('${alex}', '${remy}', '2026-12-03T10:00:00Z');
  `)
  await signIn(alex)
  const { rows } = await db.query<{ id: string; name: string }>('select * from public.incoming_friend_requests()')
  expect(rows).toEqual([{ id: jo, name: 'Jo' }, { id: sam, name: 'Sam' }])
  await signIn(remy)
  const remys = await db.query<{ id: string; name: string }>('select * from public.incoming_friend_requests()')
  expect(remys.rows).toEqual([{ id: alex, name: 'Alex' }])
})

it('lists no friend requests for a signed-out visitor', async () => {
  await db.exec(`insert into public.friend_requests (from_id, to_id) values ('${sam}', '${alex}')`)
  await db.exec('reset role; set role anon')
  await expect(db.query('select * from public.incoming_friend_requests()')).rejects.toThrow()
})
