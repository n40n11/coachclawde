-- ---------------------------------------------------------------------------
-- 0008_pilot_analytics — opt-in usage events for the pilot study.
--
-- Taking part is required: onboarding asks every athlete to agree, and
-- agreeing gives them a random participant id, kept on their profile so every
-- device they use counts as the same participant. Without one the app records
-- nothing.
--
-- Each event holds only the participant id, the event type and when it
-- happened. The three together are the primary key, so an event the app sends
-- twice (a retry after a dropped connection) is stored once: the app inserts
-- with "on conflict do nothing".
--
-- Signed-in users may only insert, and only under the participant id on
-- their own profile: nobody can add events for another participant, or any
-- events before they've joined. The profile must reach the database before
-- its first event does; the app sends queued events after each profile push.
-- Nobody but the service role can read the table, so one tester can never see
-- another's events. Read it in the Supabase dashboard or with the
-- service-role key.
--
-- Apply before releasing the build that adds pilot consent: that build sends
-- pilot_participant_id with every profile save.
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists pilot_participant_id uuid;

create table if not exists public.analytics_events (
  participant_id uuid        not null,
  event_type     text        not null check (event_type in (
    'pilot_enrolled',
    'onboarding_completed',
    'plan_prompt_copied',
    'plan_imported',
    'workout_completed',
    'weekly_checkin_completed',
    'plan_import_failed',
    'feedback_submitted'
  )),
  occurred_at    timestamptz not null,
  primary key (participant_id, event_type, occurred_at)
);

alter table public.analytics_events enable row level security;

drop policy if exists "signed-in users may add analytics events" on public.analytics_events;
drop policy if exists "participants may add their own analytics events" on public.analytics_events;
create policy "participants may add their own analytics events"
  on public.analytics_events for insert
  to authenticated
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.pilot_participant_id = analytics_events.participant_id
    )
  );

notify pgrst, 'reload schema';
