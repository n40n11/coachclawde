-- 0014_athlete_headbands: the avatar headband colour each athlete picks in
-- Settings, readable by any signed-in account so the same athlete looks the
-- same in search results, friend lists, notifications and feed bylines.
--
-- The athlete writes it through the existing owner-only profiles policy. The
-- app's profile push names its columns, so it never overwrites this one.
-- Unknown values read as the default ("classic") in the app, so new colours
-- need no migration; the check only keeps the column short and plain.
alter table public.profiles
  add column if not exists headband text check (headband ~ '^[a-z]{1,20}$');

create function feed_private.athlete_headbands(targets uuid[])
returns table (id uuid, headband text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.headband from public.profiles p
  where auth.uid() is not null and p.headband is not null
    and p.id = any (targets[1:200]);
$$;

create function public.athlete_headbands(targets uuid[])
returns table (id uuid, headband text)
language sql security invoker set search_path = ''
as $$ select * from feed_private.athlete_headbands(targets); $$;

revoke execute on function feed_private.athlete_headbands(uuid[]), public.athlete_headbands(uuid[]) from public, anon, authenticated;
grant execute on function feed_private.athlete_headbands(uuid[]), public.athlete_headbands(uuid[]) to authenticated;
