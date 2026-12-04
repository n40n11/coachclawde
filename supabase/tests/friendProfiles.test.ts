import { existsSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'

const alex = '00000000-0000-4000-8000-00000000000a'
const sam = '00000000-0000-4000-8000-00000000000b'
const jo = '00000000-0000-4000-8000-00000000000c'
const remy = '00000000-0000-4000-8000-00000000000d'
const db = new PGlite()
const migration = new URL('../migrations/0012_friend_links_and_profiles.sql', import.meta.url)

async function signIn(id: string) {
  await db.exec('reset role; set role authenticated')
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id])
}

async function value<T>(sql: string, ...args: unknown[]): Promise<T> {
  const { rows } = await db.query<{ result: T }>(`select ${sql} as result`, args)
  return rows[0].result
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
  for (const file of ['0001_init', '0010_workout_feed', '0011_joint_workouts']) {
    await db.exec(readFileSync(new URL(`../migrations/${file}.sql`, import.meta.url), 'utf8'))
  }
  if (existsSync(migration)) await db.exec(readFileSync(migration, 'utf8'))
  const summary = new URL('../migrations/0015_shared_workout_details.sql', import.meta.url)
  if (existsSync(summary)) await db.exec(readFileSync(summary, 'utf8'))
  const usernames = new URL('../migrations/0016_athlete_usernames.sql', import.meta.url)
  if (existsSync(usernames)) await db.exec(readFileSync(usernames, 'utf8'))
  const workoutCounts = new URL('../migrations/0018_profile_workout_counts.sql', import.meta.url)
  if (existsSync(workoutCounts)) await db.exec(readFileSync(workoutCounts, 'utf8'))
  const setDetails = new URL('../migrations/0019_shared_set_details.sql', import.meta.url)
  if (existsSync(setDetails)) await db.exec(readFileSync(setDetails, 'utf8'))
}, 30_000)

beforeEach(async () => {
  await db.exec('reset role; delete from auth.users')
  await db.exec(`
    insert into auth.users values
      ('${alex}', '{"full_name":"Alex Green"}'), ('${sam}', '{"full_name":"Sam"}'),
      ('${jo}', '{"full_name":"Jo"}'), ('${remy}', '{"full_name":"Remy"}');
    grant select on public.logged_sessions, public.profiles to authenticated;
  `)
})

afterAll(() => db.close())

async function invite(owner: string) {
  await signIn(owner)
  return value<string>('public.reset_friend_link()')
}

async function connect(owner: string, guest: string) {
  const code = await invite(owner)
  await signIn(guest)
  await value('public.accept_friend_link($1)', code)
}

it('lets guests see only the inviter first name, reuses the link, and invalidates it on reset', async () => {
  expect(await value("to_regprocedure('public.friend_link_owner(uuid)') is not null")).toBe(true)
  await signIn(alex)
  const { rows: [{ code }] } = await db.query<{ code: string }>(
    'insert into public.friend_links (user_id) values ($1) returning code', [alex],
  )
  await expect(value('public.accept_friend_link($1)', code)).rejects.toThrow(/invite link/i)

  await db.exec("reset role; set request.jwt.claim.sub = ''; set role anon")
  expect(await value('public.friend_link_owner($1)', code)).toBe('Alex')
  await expect(db.query('select * from public.friend_links')).rejects.toThrow(/permission denied/)
  await expect(value('public.accept_friend_link($1)', code)).rejects.toThrow(/permission denied/)

  await signIn(sam)
  expect((await db.query('select * from public.friend_links')).rows).toEqual([])
  const alexSummary = { id: alex, name: 'Alex Green' }
  expect(await value('public.accept_friend_link($1)', code)).toEqual(alexSummary)
  expect(await value('public.accept_friend_link($1)', code)).toEqual(alexSummary)
  await signIn(jo)
  expect(await value('public.accept_friend_link($1)', code)).toEqual(alexSummary)

  const reset = await invite(alex)
  expect(reset).not.toBe(code)
  await signIn(remy)
  expect(await value('public.friend_link_owner($1)', code)).toBeNull()
  await expect(value('public.accept_friend_link($1)', code)).rejects.toThrow(/invite link/i)
  expect(await value('public.accept_friend_link($1)', reset)).toEqual(alexSummary)
})

it('allows requests only through a mutual friend and creates a friendship only on acceptance', async () => {
  expect(await value("to_regprocedure('public.athlete_profile(uuid)') is not null")).toBe(true)
  await connect(alex, sam)
  await connect(alex, jo)
  await signIn(remy)
  expect(await value('public.athlete_profile($1)', jo)).toBeNull()
  await expect(value('public.request_friend($1)', jo)).rejects.toThrow(/mutual friend/i)

  await signIn(sam)
  expect(await value('public.athlete_profile($1)', jo)).toEqual({
    id: jo, name: 'Jo', friend_count: 1, mutual_friend_count: 1, relation: 'none', workout_count: 0,
  })
  expect((await db.query('select * from public.athlete_friends($1)', [jo])).rows).toEqual([])
  expect((await db.query('select * from public.athlete_workouts($1)', [jo])).rows).toEqual([])
  expect((await db.query('select * from public.athlete_activity($1, current_date - 30)', [jo])).rows).toEqual([])
  await value('public.request_friend($1)', jo)
  await value('public.request_friend($1)', jo)
  expect(await value("public.athlete_profile($1)->>'relation'", jo)).toBe('requested')
  await value('public.cancel_friend_request($1)', jo)
  expect(await value("public.athlete_profile($1)->>'relation'", jo)).toBe('none')
  await value('public.request_friend($1)', jo)

  await signIn(remy)
  expect((await db.query('select * from public.friend_requests')).rows).toEqual([])
  await value('public.respond_friend_request($1, true)', sam)
  await signIn(jo)
  expect(await value("public.athlete_profile($1)->>'relation'", sam)).toBe('incoming')
  await value('public.respond_friend_request($1, false)', sam)
  expect(await value("public.athlete_profile($1)->>'relation'", sam)).toBe('none')
  await value('public.request_friend($1)', sam)
  await signIn(sam)
  await value('public.respond_friend_request($1, true)', jo)
  expect(await value("public.athlete_profile($1)->>'relation'", jo)).toBe('friend')
  expect((await db.query('select * from public.athlete_friends($1)', [jo])).rows)
    .toEqual([{ id: alex, name: 'Alex Green' }, { id: sam, name: 'Sam' }])
  expect((await db.query('select * from public.friend_requests')).rows).toEqual([])
})

it('pages every completed workout for direct friends and keeps private health fields out', async () => {
  expect(await value("to_regprocedure('public.athlete_activity(uuid,date)') is not null")).toBe(true)
  await db.exec(`
    insert into public.logged_sessions (user_id, id, date, type, status, session) values
      ('${alex}', 'a', '2026-11-01', 'weights', 'complete',
        '{"title":"Upper","startedAt":"2026-11-01T10:00:00Z","completedAt":"2026-11-01T11:00:00Z","painNotes":"Private","loggedExercises":[{}]}'),
      ('${alex}', 'b', '2026-11-01', 'weights', 'complete',
        '{"title":"Planned","completedAt":"2026-11-01T11:00:00Z","substitute":{"activity":"Cycling","minutes":25,"note":"Private"},"companions":{"others":"Private"}}'),
      ('${alex}', 'older', '2026-10-15', 'weights', 'complete', '{"title":"Older"}'),
      ('${alex}', 'draft', '2026-11-01', 'weights', 'in-progress', '{}');
    insert into public.workout_posts (author_id, session_id, author_name, title, caption, worked_out_with)
    values ('${alex}', 'a', 'Alex', 'Upper', 'Shared caption', 'Cam');
  `)
  await connect(alex, sam)
  await connect(sam, jo)
  const workouts = (target: string, before: string | null = null, id: string | null = null) =>
    db.query('select * from public.athlete_workouts($1, $2, $3, 1)', [target, before, id])

  await signIn(jo)
  expect((await workouts(alex)).rows).toEqual([])
  await signIn(sam)
  expect((await db.query('select session from public.logged_sessions')).rows).toEqual([])
  expect((await workouts(alex)).rows).toEqual([{
    session_id: 'b', date: new Date('2026-11-01'), title: 'Cycling', duration_seconds: 1500,
    completed_at: new Date('2026-11-01T11:00:00Z'), caption: null, worked_out_with: null, tagged_friends: [],
  }])
  expect((await workouts(alex, '2026-11-01T11:00:00Z', 'b')).rows).toEqual([{
    session_id: 'a', date: new Date('2026-11-01'), title: 'Upper', duration_seconds: 3600,
    completed_at: new Date('2026-11-01T11:00:00Z'), caption: 'Shared caption', worked_out_with: 'Cam', tagged_friends: [],
  }])
  expect((await workouts(alex, '2026-11-01T11:00:00Z', 'a')).rows).toMatchObject([{ session_id: 'older' }])
  expect((await db.query('select * from public.athlete_activity($1, $2)', [alex, '2026-11-01'])).rows)
    .toEqual([{ date: new Date('2026-11-01'), count: 2 }])
  await db.query('delete from public.feed_friends where user_a = $1 and user_b = $2', [alex, sam])
  expect((await workouts(alex)).rows).toEqual([])
})

it('counts finished workouts on a profile for anyone who can see it, and never drafts or skips', async () => {
  await db.exec(`
    insert into public.logged_sessions (user_id, id, date, type, status, session) values
      ('${jo}', 'one', '2026-11-01', 'weights', 'complete', '{}'),
      ('${jo}', 'two', '2026-11-02', 'weights', 'complete', '{}'),
      ('${jo}', 'draft', '2026-11-03', 'weights', 'in-progress', '{}'),
      ('${jo}', 'missed', '2026-11-04', 'weights', 'skipped', '{}');
  `)
  await connect(alex, sam)
  await connect(alex, jo)
  await signIn(jo)
  expect(await value("(public.athlete_profile($1)->>'workout_count')::int", jo)).toBe(2)
  await signIn(alex)
  expect(await value("(public.athlete_profile($1)->>'workout_count')::int", jo)).toBe(2)
  await signIn(sam)
  expect(await value("public.athlete_profile($1)->>'relation'", jo)).toBe('none')
  expect(await value("(public.athlete_profile($1)->>'workout_count')::int", jo)).toBe(2)
  await signIn(remy)
  expect(await value('public.athlete_profile($1)', jo)).toBeNull()
})

it('shows shared exercise totals to current friends and lets only the author edit the caption', async () => {
  expect(await value("to_regprocedure('public.shared_workout_summary(uuid,text)') is not null")).toBe(true)
  await db.query(`insert into public.logged_sessions (user_id, id, date, type, status, session)
    values ($1, 'upper', '2026-11-01', 'weights', 'complete', $2)`, [alex, JSON.stringify({
    loggedExercises: [{ name: 'Bench', sets: [{ completed: true, weightKg: 100 }, { skipped: true }] }],
    painNotes: 'Private', feedPost: { title: 'Upper', durationSeconds: 1800 },
  })])
  const summary = () => value('public.shared_workout_summary($1,$2)', alex, 'upper')
  await connect(alex, sam)
  expect(await summary()).toEqual({ title: 'Upper', date: '2026-11-01', duration_seconds: 1800, exercises: [{ name: 'Bench', sets: 1, details: [{ weight_kg: 100 }] }] })
  const edit = () => db.query("update public.workout_posts set caption = 'Edited' returning caption")
  expect((await edit()).rows).toEqual([])
  await signIn(jo)
  expect(await summary()).toBeNull()
  await signIn(alex)
  expect((await edit()).rows).toEqual([{ caption: 'Edited' }])
  await db.query('delete from public.feed_friends where user_a = $1 and user_b = $2', [alex, sam])
  await signIn(sam)
  expect(await summary()).toBeNull()
})

it('shows friends each finished set’s weight, reps and time only while the author shows them', async () => {
  await db.query(`insert into public.logged_sessions (user_id, id, date, type, status, session)
    values ($1, 'legs', '2026-11-02', 'weights', 'complete', $2)`, [alex, JSON.stringify({
    loggedExercises: [
      { name: 'Squat', sets: [
        { completed: true, weightKg: 100, actualReps: 5 }, { completed: true, weightKg: 102.5, actualReps: 4 },
        { completed: false, weightKg: 105 }, { completed: true, skipped: true, weightKg: 105 },
      ] },
      { name: 'Plank', sets: [{ completed: true, actualSeconds: 45 }] },
    ],
    feedPost: { title: 'Legs', durationSeconds: 1800, showDetails: true },
  })])
  const exercises = () => value("public.shared_workout_summary($1,$2)->'exercises'", alex, 'legs')
  const showDetails = (on: boolean) =>
    db.query('update public.workout_posts set show_details = $1 returning show_details', [on])
  await connect(alex, sam)
  expect(await exercises()).toEqual([
    { name: 'Squat', sets: 2, details: [{ weight_kg: 100, reps: 5 }, { weight_kg: 102.5, reps: 4 }] },
    { name: 'Plank', sets: 1, details: [{ seconds: 45 }] },
  ])
  expect((await showDetails(false)).rows).toEqual([])
  await signIn(alex)
  expect((await showDetails(false)).rows).toEqual([{ show_details: false }])
  await signIn(sam)
  expect(await exercises()).toEqual([{ name: 'Squat', sets: 2 }, { name: 'Plank', sets: 1 }])
})

it('posts a finished workout with its weights shown unless the athlete unticked them', async () => {
  await db.query(`insert into public.logged_sessions (user_id, id, date, type, status, session) values
    ($1, 'shown', '2026-11-02', 'weights', 'complete', '{"feedPost":{"title":"Shown"}}'),
    ($1, 'hidden', '2026-11-03', 'weights', 'complete', '{"feedPost":{"title":"Hidden","showDetails":false}}')`, [alex])
  await signIn(alex)
  expect((await db.query('select session_id, show_details from public.workout_posts order by session_id')).rows)
    .toEqual([{ session_id: 'hidden', show_details: false }, { session_id: 'shown', show_details: true }])
})

it('finds new athletes by username and moves accepted requests from search to the friend list', async () => {
  expect(await value("to_regprocedure('public.find_athletes(text)') is not null")).toBe(true)
  const search = () => db.query('select * from public.find_athletes($1)', ['sA'])
  await signIn(alex)
  expect((await search()).rows).toEqual([{ id: sam, name: 'Sam', username: 'sam', relation: 'none' }])
  await expect(value('public.request_by_username($1,$2)', 'sam', jo)).rejects.toThrow(/changed/)
  await value('public.request_by_username($1,$2)', 'Sam', sam)
  await value('public.request_by_username($1,$2)', 'sam', sam)
  expect((await search()).rows[0]).toMatchObject({ relation: 'requested' })
  await signIn(sam)
  expect((await db.query("select relation from public.find_athletes('alex')")).rows).toEqual([{ relation: 'incoming' }])
  await value('public.respond_friend_request($1,true)', alex)
  await signIn(alex)
  expect((await search()).rows).toEqual([])
  expect((await db.query('select id from public.athlete_friends($1)', [alex])).rows).toEqual([{ id: sam }])
  await expect(db.query("update public.athlete_usernames set username = 'sam'")).rejects.toThrow(/unique/)
  await db.query("update public.athlete_usernames set username = 'alex_runs'")
  await signIn(remy)
  expect((await db.query("select id from public.find_athletes('X gREen')")).rows).toEqual([{ id: alex }])
  expect((await db.query("select id from public.find_athletes('%%')")).rows).toEqual([])
  expect((await db.query("select id from public.find_athletes('alex_r')")).rows).toEqual([{ id: alex }])
  await db.exec('reset role; set role anon')
  await expect(search()).rejects.toThrow(/permission denied/)
})
