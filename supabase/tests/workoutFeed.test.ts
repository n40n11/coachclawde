import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, expect, it } from 'vitest'

const alex = '00000000-0000-4000-8000-00000000000a'
const sam = '00000000-0000-4000-8000-00000000000b'
const stranger = '00000000-0000-4000-8000-00000000000c'
const db = new PGlite()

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
    grant usage on schema auth to authenticated;
  `)
  await db.exec(readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'))
  await db.exec(`
    grant select on public.logged_sessions to authenticated;
    insert into auth.users (id) values ('${alex}'), ('${sam}'), ('${stranger}');
    insert into public.logged_sessions (user_id, id, date, type, status, session)
    values ('${alex}', 'log', current_date, 'weights', 'complete', '{"painNotes":"private"}'),
           ('${alex}', 'draft', current_date, 'weights', 'in-progress', '{}');
  `)
  await db.exec(readFileSync(new URL('../migrations/0010_workout_feed.sql', import.meta.url), 'utf8'))
}, 30_000)

afterAll(() => db.close())

it('shares only posted workouts with connected friends and revokes access when they disconnect', async () => {
  const { rows } = await db.query("select to_regclass('public.workout_posts') as posts")
  expect(rows[0]).toEqual({ posts: 'workout_posts' })

  await signIn(alex)
  const invite = await db.query<{ code: string }>('insert into public.feed_invites (user_id) values ($1) returning code', [alex])
  const code = invite.rows[0].code
  await expect(db.query(`insert into public.workout_posts (author_id, session_id, author_name, title)
    values ($1, 'draft', 'Alex', 'Draft')`, [alex])).rejects.toThrow(/row-level security/)
  await db.query(`insert into public.workout_posts (author_id, session_id, author_name, title, duration_seconds, caption)
    values ($1, 'log', 'Alex', 'Upper A', 3180, 'Good session')`, [alex])

  await signIn(stranger)
  expect((await db.query('select title from public.workout_posts')).rows).toEqual([])
  expect((await db.query('select code from public.feed_invites')).rows).toEqual([])
  await expect(db.query('insert into public.feed_friends (user_a, user_b) values ($1, $2)', [alex, stranger]))
    .rejects.toThrow(/permission denied/)

  await signIn(sam)
  await db.query('select public.connect_feed_friend($1)', [code])
  expect((await db.query('select title, duration_seconds, caption from public.workout_posts')).rows)
    .toEqual([{ title: 'Upper A', duration_seconds: 3180, caption: 'Good session' }])
  expect((await db.query('select session from public.logged_sessions')).rows).toEqual([])
  expect((await db.query('delete from public.workout_posts returning title')).rows).toEqual([])

  await signIn(stranger)
  await expect(db.query('select public.connect_feed_friend($1)', [code])).rejects.toThrow(/Invite code/)

  await signIn(sam)
  await db.query('delete from public.feed_friends where user_a = $1 and user_b = $2', [alex, sam])
  expect((await db.query('select title from public.workout_posts')).rows).toEqual([])

  await db.exec('reset role')
  await db.query("delete from public.logged_sessions where user_id = $1 and id = 'log'", [alex])
  expect((await db.query('select title from public.workout_posts')).rows).toEqual([])
  await db.exec('set role anon')
  await expect(db.query('select title from public.workout_posts')).rejects.toThrow(/permission denied/)
  await expect(db.query('select public.connect_feed_friend($1)', [code])).rejects.toThrow(/permission denied/)

})
