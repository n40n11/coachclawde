create or replace function feed_private.athlete_profile(target uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with details as (
    select
      (select count(*) from feed_private.friend_ids(target)) as friend_count,
      (select count(*) from (
        select feed_private.friend_ids(target) intersect select feed_private.friend_ids(auth.uid())
      ) mutual where target <> auth.uid()) as mutual_friend_count,
      (select count(*) from public.logged_sessions log
        where log.user_id = target and log.status = 'complete') as workout_count,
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
