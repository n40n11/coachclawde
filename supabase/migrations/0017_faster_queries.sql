-- ---------------------------------------------------------------------------
-- 0017_faster_queries — cheaper reads as the number of athletes grows.
--
-- The owner-only policies from 0001, 0006 and 0008 called auth.uid() bare,
-- so Postgres worked it out again for every row it checked. Wrapped in a
-- select it is worked out once per query (Supabase's performance advisor,
-- lint 0003_auth_rls_initplan). Who can see what is unchanged.
--
-- incoming_friend_requests() returns everyone who has asked the signed-in
-- athlete to be friends, with their display names, newest first. The app
-- used to read friend_requests and then call athlete_profile once per
-- request; this is one call.
-- ---------------------------------------------------------------------------
alter policy "profiles are owner-only" on public.profiles
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

alter policy "week_plans are owner-only" on public.week_plans
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

alter policy "logged_sessions are owner-only" on public.logged_sessions
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

alter policy "check_ins are owner-only" on public.check_ins
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

alter policy "participants may add their own analytics events" on public.analytics_events
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.pilot_participant_id = analytics_events.participant_id
    )
  );

create function feed_private.incoming_friend_requests()
returns table (id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select request.from_id, feed_private.athlete_name(request.from_id)
  from public.friend_requests request
  where request.to_id = auth.uid()
  order by request.created_at desc, request.from_id;
$$;

create function public.incoming_friend_requests()
returns table (id uuid, name text)
language sql security invoker set search_path = ''
as $$ select * from feed_private.incoming_friend_requests(); $$;

revoke execute on function feed_private.incoming_friend_requests(), public.incoming_friend_requests() from public, anon, authenticated;
grant execute on function feed_private.incoming_friend_requests(), public.incoming_friend_requests() to authenticated;

notify pgrst, 'reload schema';
