import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, expect, it } from 'vitest'

const alex = '00000000-0000-4000-8000-00000000000a'
const sam = '00000000-0000-4000-8000-00000000000b'
const db = new PGlite()

async function signIn(id: string) {
  await ready
  await db.exec('reset role; set role authenticated')
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id])
}

async function headbands(...ids: string[]) {
  const { rows } = await db.query<{ id: string; headband: string }>(
    'select * from public.athlete_headbands($1::uuid[]) order by id', [ids],
  )
  return rows
}

const ready = (async () => {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated, anon;
  `)
  for (const file of ['0001_init', '0010_workout_feed', '0011_joint_workouts', '0012_friend_links_and_profiles', '0014_athlete_headbands']) {
    await db.exec(readFileSync(new URL(`../migrations/${file}.sql`, import.meta.url), 'utf8'))
  }
  await db.exec(`
    insert into auth.users values ('${alex}', '{"full_name":"Alex"}'), ('${sam}', '{"full_name":"Sam"}');
    grant select, update on public.profiles to authenticated;
  `)
})()
ready.catch(() => {})

afterAll(() => db.close())

it("lets any signed-in athlete see another athlete's chosen headband, friends or not", async () => {
  await signIn(alex)
  await db.query('update public.profiles set headband = $1 where id = $2', ['green', alex])
  await signIn(sam)
  expect(await headbands(alex, sam)).toEqual([{ id: alex, headband: 'green' }])
}, 30_000)

it("never lets an athlete change someone else's headband", async () => {
  await signIn(sam)
  await db.query('update public.profiles set headband = $1 where id = $2', ['pink', alex])
  await signIn(alex)
  expect(await headbands(alex)).toEqual([{ id: alex, headband: 'green' }])
})

it('rejects a headband value that is not a plain colour name', async () => {
  await signIn(alex)
  await expect(db.query('update public.profiles set headband = $1 where id = $2', ['<b>red</b>', alex]))
    .rejects.toThrow(/check constraint/)
})

it('shows nothing to a signed-out visitor', async () => {
  await ready
  await db.exec("reset role; set request.jwt.claim.sub = ''; set role anon")
  await expect(headbands(alex)).rejects.toThrow(/permission denied/)
})
