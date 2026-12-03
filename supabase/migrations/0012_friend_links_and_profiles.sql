create table public.friend_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code uuid not null unique default gen_random_uuid()
);
create table public.friend_requests (
  from_id uuid not null references auth.users (id) on delete cascade,
  to_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (from_id, to_id),
  check (from_id <> to_id)
);
create index friend_requests_to_id_idx on public.friend_requests (to_id);

alter table public.friend_links enable row level security;
alter table public.friend_requests enable row level security;
revoke all on public.friend_links, public.friend_requests from public, anon, authenticated;
grant select, insert (user_id) on public.friend_links to authenticated;
grant select on public.friend_requests to authenticated;
create policy "read own link" on public.friend_links for select to authenticated
  using (user_id = (select auth.uid()));
create policy "create own link" on public.friend_links for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "read own friend requests" on public.friend_requests for select to authenticated
  using ((select auth.uid()) in (from_id, to_id));

create function feed_private.athlete_name(target uuid) returns text
language sql stable set search_path = '' as $$
  select coalesce((select nullif(left(btrim(name), 100), '') from public.profiles where id = target), 'Athlete');
$$;

create function feed_private.friend_ids(target uuid) returns setof uuid
language sql stable set search_path = '' as $$
  select user_b from public.feed_friends where user_a = target
  union all select user_a from public.feed_friends where user_b = target;
$$;

create function feed_private.can_read_athlete(target uuid) returns boolean
language sql stable set search_path = '' as $$
  select auth.uid() is not null and (target = auth.uid() or target in (select feed_private.friend_ids(auth.uid())));
$$;

create function feed_private.lock_friend_pair(caller uuid, target uuid) returns void
language sql volatile set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended(least(caller, target)::text || greatest(caller, target)::text, 0));
$$;

create function feed_private.add_friendship(caller uuid, target uuid) returns void
language sql volatile set search_path = '' as $$
  insert into public.feed_friends (user_a, user_b, name_a, name_b)
  select a, b, feed_private.athlete_name(a), feed_private.athlete_name(b)
  from (select least(caller, target) as a, greatest(caller, target) as b) pair
  on conflict (user_a, user_b) do nothing;
  delete from public.friend_requests
  where (from_id, to_id) in ((caller, target), (target, caller));
$$;

create function feed_private.friend_link_owner(invite_code uuid) returns text
language sql stable security definer set search_path = '' as $$
  select substring(feed_private.athlete_name(user_id) from '^[^[:space:]]+')
  from public.friend_links where code = invite_code;
$$;

create function feed_private.accept_friend_link(invite_code uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  owner_id uuid;
begin
  select user_id into owner_id from public.friend_links where code = invite_code for share;
  if caller is null or owner_id is null or owner_id = caller then
    raise exception 'This invite link is invalid or belongs to you.';
  end if;
  perform feed_private.lock_friend_pair(caller, owner_id);
  perform feed_private.add_friendship(caller, owner_id);
  return jsonb_build_object('id', owner_id, 'name', feed_private.athlete_name(owner_id));
end;
$$;

create function feed_private.reset_friend_link() returns uuid
language sql security definer set search_path = '' as $$
  insert into public.friend_links (user_id) values (auth.uid())
  on conflict (user_id) do update set code = excluded.code
  returning code;
$$;

create function feed_private.request_friend(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare caller uuid := auth.uid();
begin
  if caller is null or target is null or target = caller then
    raise exception 'Choose an athlete who shares a mutual friend.';
  end if;
  perform feed_private.lock_friend_pair(caller, target);
  if feed_private.can_read_athlete(target) then return; end if;
  if not exists (select feed_private.friend_ids(caller) intersect select feed_private.friend_ids(target)) then
    raise exception 'Choose an athlete who shares a mutual friend.';
  end if;
  if exists (select 1 from public.friend_requests where from_id = target and to_id = caller) then
    raise exception 'Accept the incoming friend request to connect.';
  end if;
  insert into public.friend_requests (from_id, to_id) values (caller, target) on conflict do nothing;
end;
$$;

create function feed_private.respond_friend_request(sender uuid, accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare caller uuid := auth.uid();
begin
  if caller is null or sender is null then return; end if;
  perform feed_private.lock_friend_pair(caller, sender);
  delete from public.friend_requests where from_id = sender and to_id = caller;
  if found and accept then perform feed_private.add_friendship(caller, sender); end if;
end;
$$;

create function feed_private.cancel_friend_request(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or target is null then return; end if;
  perform feed_private.lock_friend_pair(auth.uid(), target);
  delete from public.friend_requests where from_id = auth.uid() and to_id = target;
end;
$$;

create function feed_private.athlete_profile(target uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with details as (
    select
      (select count(*) from feed_private.friend_ids(target)) as friend_count,
      (select count(*) from (
        select feed_private.friend_ids(target) intersect select feed_private.friend_ids(auth.uid())
      ) mutual where target <> auth.uid()) as mutual_friend_count,
      case
        when target = auth.uid() then 'self'
        when feed_private.can_read_athlete(target) then 'friend'
        when exists (select 1 from public.friend_requests where from_id = auth.uid() and to_id = target) then 'requested'
        when exists (select 1 from public.friend_requests where from_id = target and to_id = auth.uid()) then 'incoming'
        else 'none'
      end as relation
  )
  select to_jsonb(details) || jsonb_build_object('id', target, 'name', feed_private.athlete_name(target))
  from details where auth.uid() is not null and (relation <> 'none' or mutual_friend_count > 0);
$$;

create function feed_private.athlete_friends(target uuid)
returns table (id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select friend, feed_private.athlete_name(friend)
  from feed_private.friend_ids(target) as friend
  where feed_private.can_read_athlete(target)
  order by 2, 1;
$$;

create function feed_private.workout_timestamp(value text) returns timestamptz
language plpgsql stable strict set search_path = '' as $$
begin
  if value !~ '^\d{4}-\d{2}-\d{2}T' then return null; end if;
  return value::timestamptz;
exception when invalid_datetime_format or datetime_field_overflow then
  return null;
end;
$$;

create function feed_private.athlete_workouts(target uuid, before_at timestamptz, before_id text, page_size integer)
returns table (session_id text, date date, title text, duration_seconds integer, completed_at timestamptz,
               caption text, worked_out_with text, tagged_friends jsonb)
language sql stable security definer set search_path = '' as $$
  with workouts as (
    select log.id, log.date, log.session->>'title' as title, log.session->'substitute' as substitute,
           feed_private.workout_timestamp(log.session->>'startedAt') as started_at,
           feed_private.workout_timestamp(log.session->>'completedAt') as finished_at
    from public.logged_sessions log
    where log.user_id = target and log.status = 'complete' and feed_private.can_read_athlete(target)
  ), page as (
    select *, coalesce(finished_at, date::timestamp at time zone 'UTC') as completed_at from workouts
  )
  select page.id, page.date,
         coalesce(nullif(left(btrim(coalesce(nullif(substitute->>'activity', ''), page.title)), 160), ''), 'Workout'),
         case when duration.seconds between 0 and 2147483647 then round(duration.seconds)::integer end,
         page.completed_at, post.caption, post.worked_out_with, coalesce(post.tagged_friends, '[]'::jsonb)
  from page
  left join public.workout_posts post on post.author_id = target and post.session_id = page.id
  cross join lateral (select case when jsonb_typeof(substitute->'minutes') = 'number'
    then (substitute->>'minutes')::numeric * 60
    else extract(epoch from finished_at - started_at) end as seconds) duration
  where before_at is null or (page.completed_at, page.id) < (before_at, coalesce(before_id, ''))
  order by page.completed_at desc, page.id desc
  limit greatest(1, least(coalesce(page_size, 20), 50));
$$;

create function feed_private.athlete_activity(target uuid, since date)
returns table (date date, count integer)
language sql stable security definer set search_path = '' as $$
  select log.date, count(*)::integer from public.logged_sessions log
  where log.user_id = target and log.status = 'complete' and log.date >= since
    and feed_private.can_read_athlete(target)
  group by log.date order by log.date;
$$;

revoke execute on function feed_private.athlete_name(uuid), feed_private.friend_ids(uuid),
  feed_private.can_read_athlete(uuid), feed_private.lock_friend_pair(uuid, uuid),
  feed_private.add_friendship(uuid, uuid), feed_private.workout_timestamp(text) from public, anon, authenticated;

create function public.friend_link_owner(invite_code uuid)
returns text
language sql security invoker set search_path = ''
as $$ select feed_private.friend_link_owner(invite_code); $$;

create function public.accept_friend_link(invite_code uuid)
returns jsonb
language sql security invoker set search_path = ''
as $$ select feed_private.accept_friend_link(invite_code); $$;

create function public.reset_friend_link()
returns uuid
language sql security invoker set search_path = ''
as $$ select feed_private.reset_friend_link(); $$;

create function public.request_friend(target uuid)
returns void
language sql security invoker set search_path = ''
as $$ select feed_private.request_friend(target); $$;

create function public.respond_friend_request(sender uuid, accept boolean)
returns void
language sql security invoker set search_path = ''
as $$ select feed_private.respond_friend_request(sender, accept); $$;

create function public.cancel_friend_request(target uuid)
returns void
language sql security invoker set search_path = ''
as $$ select feed_private.cancel_friend_request(target); $$;

create function public.athlete_profile(target uuid)
returns jsonb
language sql security invoker set search_path = ''
as $$ select feed_private.athlete_profile(target); $$;

create function public.athlete_friends(target uuid)
returns table (id uuid, name text)
language sql security invoker set search_path = ''
as $$ select * from feed_private.athlete_friends(target); $$;

create function public.athlete_workouts(target uuid, before_at timestamptz default null, before_id text default null, page_size integer default 20)
returns table (session_id text, date date, title text, duration_seconds integer, completed_at timestamptz,
               caption text, worked_out_with text, tagged_friends jsonb)
language sql security invoker set search_path = ''
as $$ select * from feed_private.athlete_workouts(target, before_at, before_id, page_size); $$;

create function public.athlete_activity(target uuid, since date)
returns table (date date, count integer)
language sql security invoker set search_path = ''
as $$ select * from feed_private.athlete_activity(target, since); $$;

grant usage on schema feed_private to anon;
revoke execute on function feed_private.friend_link_owner(uuid), public.friend_link_owner(uuid) from public, anon, authenticated;
grant execute on function feed_private.friend_link_owner(uuid), public.friend_link_owner(uuid) to anon, authenticated;
revoke execute on function feed_private.accept_friend_link(uuid), public.accept_friend_link(uuid) from public, anon, authenticated;
grant execute on function feed_private.accept_friend_link(uuid), public.accept_friend_link(uuid) to authenticated;
revoke execute on function feed_private.reset_friend_link(), public.reset_friend_link() from public, anon, authenticated;
grant execute on function feed_private.reset_friend_link(), public.reset_friend_link() to authenticated;
revoke execute on function feed_private.request_friend(uuid), public.request_friend(uuid) from public, anon, authenticated;
grant execute on function feed_private.request_friend(uuid), public.request_friend(uuid) to authenticated;
revoke execute on function feed_private.respond_friend_request(uuid, boolean), public.respond_friend_request(uuid, boolean) from public, anon, authenticated;
grant execute on function feed_private.respond_friend_request(uuid, boolean), public.respond_friend_request(uuid, boolean) to authenticated;
revoke execute on function feed_private.cancel_friend_request(uuid), public.cancel_friend_request(uuid) from public, anon, authenticated;
grant execute on function feed_private.cancel_friend_request(uuid), public.cancel_friend_request(uuid) to authenticated;
revoke execute on function feed_private.athlete_profile(uuid), public.athlete_profile(uuid) from public, anon, authenticated;
grant execute on function feed_private.athlete_profile(uuid), public.athlete_profile(uuid) to authenticated;
revoke execute on function feed_private.athlete_friends(uuid), public.athlete_friends(uuid) from public, anon, authenticated;
grant execute on function feed_private.athlete_friends(uuid), public.athlete_friends(uuid) to authenticated;
revoke execute on function feed_private.athlete_workouts(uuid, timestamptz, text, integer), public.athlete_workouts(uuid, timestamptz, text, integer) from public, anon, authenticated;
grant execute on function feed_private.athlete_workouts(uuid, timestamptz, text, integer), public.athlete_workouts(uuid, timestamptz, text, integer) to authenticated;
revoke execute on function feed_private.athlete_activity(uuid, date), public.athlete_activity(uuid, date) from public, anon, authenticated;
grant execute on function feed_private.athlete_activity(uuid, date), public.athlete_activity(uuid, date) to authenticated;
