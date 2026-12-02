import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

const migration = (name: string) => readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8')

const ALEX = '00000000-0000-4000-8000-00000000000a'
const SAM = '00000000-0000-4000-8000-00000000000b'
const ALEX_PARTICIPANT = '11111111-0000-4000-8000-00000000000a'
const SAM_PARTICIPANT = '11111111-0000-4000-8000-00000000000b'

let db: PGlite

async function insertAs(userId: string, participantId: string, occurredAt: string) {
  await db.exec('set role authenticated')
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId])
  try {
    await db.query(
      `insert into public.analytics_events (participant_id, event_type, occurred_at)
       values ($1, 'workout_completed', $2) on conflict do nothing`,
      [participantId, occurredAt],
    )
  } finally {
    await db.exec('reset role')
  }
}

async function storedFor(participantId: string) {
  const { rows } = await db.query<{ n: number }>(
    'select count(*)::int as n from public.analytics_events where participant_id = $1',
    [participantId],
  )
  return rows[0].n
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`
    create schema auth;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb not null default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role authenticated;
  `)
  await db.exec(migration('0001_init.sql'))
  await db.exec(migration('0008_pilot_analytics.sql'))
  await db.exec(`
    grant usage on schema public, auth to authenticated;
    grant select, insert, update on all tables in schema public to authenticated;
    insert into auth.users (id) values ('${ALEX}'), ('${SAM}');
    insert into public.profiles (id, pilot_participant_id) values ('${ALEX}', '${ALEX_PARTICIPANT}'), ('${SAM}', null)
      on conflict (id) do update set pilot_participant_id = excluded.pilot_participant_id;
  `)
}, 30_000)

describe('analytics_events access', () => {
  it('stores an event a signed-in athlete sends under their own participant id', async () => {
    await insertAs(ALEX, ALEX_PARTICIPANT, '2026-12-02T09:00:00Z')
    expect(await storedFor(ALEX_PARTICIPANT)).toBe(1)
  })

  it('refuses an event a signed-in athlete sends under someone else’s participant id', async () => {
    await expect(insertAs(SAM, ALEX_PARTICIPANT, '2026-12-02T10:00:00Z')).rejects.toThrow(/row-level security/)
    expect(await storedFor(ALEX_PARTICIPANT)).toBe(1)
  })

  it('refuses events from a signed-in athlete who has not joined the pilot', async () => {
    await expect(insertAs(SAM, SAM_PARTICIPANT, '2026-12-02T11:00:00Z')).rejects.toThrow(/row-level security/)
    expect(await storedFor(SAM_PARTICIPANT)).toBe(0)
  })
})
