create table public.athlete_usernames (
  athlete_id uuid primary key references public.profiles(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,24}$')
);
alter table public.athlete_usernames enable row level security;
revoke all on public.athlete_usernames from public, anon, authenticated;
grant select, update (username) on public.athlete_usernames to authenticated;
create policy "read own username" on public.athlete_usernames for select to authenticated
  using (athlete_id = (select auth.uid()));
create policy "change own username" on public.athlete_usernames for update to authenticated
  using (athlete_id = (select auth.uid())) with check (athlete_id = (select auth.uid()));

create function feed_private.assign_username(athlete uuid, display_name text) returns void
language plpgsql set search_path = '' as $$
declare
  base text := left(trim(both '_' from regexp_replace(lower(coalesce(display_name, '')), '[^a-z0-9]+', '_', 'g')), 15);
  candidate text;
begin
  if length(base) < 3 then base := 'athlete'; end if;
  candidate := base;
  loop
    insert into public.athlete_usernames values (athlete, candidate) on conflict do nothing;
    if found or exists (select 1 from public.athlete_usernames where athlete_id = athlete) then return; end if;
    candidate := base || '_' || left(gen_random_uuid()::text, 8);
  end loop;
end;
$$;
create function feed_private.provision_username() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform feed_private.assign_username(new.id, new.name);
  return new;
end;
$$;
create trigger provision_username after insert on public.profiles
for each row execute function feed_private.provision_username();
select feed_private.assign_username(id, name) from public.profiles order by id;

create function feed_private.find_athletes(prefix text)
returns table(id uuid, name text, username text, relation text)
language sql stable security definer set search_path = '' as $$
  select u.athlete_id, coalesce(nullif(left(btrim(p.name), 100), ''), 'Athlete'), u.username,
    case when exists (select 1 from public.friend_requests r where r.from_id = auth.uid() and r.to_id = u.athlete_id) then 'requested'
         when exists (select 1 from public.friend_requests r where r.to_id = auth.uid() and r.from_id = u.athlete_id) then 'incoming'
         else 'none' end
  from public.athlete_usernames u join public.profiles p on p.id = u.athlete_id
  where auth.uid() is not null and u.athlete_id <> auth.uid()
    and char_length(btrim(prefix)) between 2 and 100
    and (starts_with(u.username, lower(btrim(prefix))) or strpos(lower(p.name), lower(btrim(prefix))) > 0)
    and not exists (select 1 from feed_private.friend_ids(auth.uid()) friend where friend = u.athlete_id)
  order by (u.username = lower(btrim(prefix))) desc, u.username limit 20;
$$;
create function public.find_athletes(prefix text)
returns table(id uuid, name text, username text, relation text)
language sql stable security invoker set search_path = '' as $$
  select * from feed_private.find_athletes(prefix);
$$;

create function feed_private.request_by_username(handle text, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare caller uuid := auth.uid();
begin
  if caller is null or target is null or target = caller then raise exception 'Choose another athlete.'; end if;
  perform feed_private.lock_friend_pair(caller, target);
  perform 1 from public.athlete_usernames where username = lower(handle) and athlete_id = target for share;
  if not found then raise exception 'This username has changed. Search again.'; end if;
  if feed_private.can_read_athlete(target) then return; end if;
  if exists (select 1 from public.friend_requests where from_id = target and to_id = caller) then
    raise exception 'Open Notifications to accept the incoming request.';
  end if;
  insert into public.friend_requests (from_id, to_id) values (caller, target) on conflict do nothing;
end;
$$;
create function public.request_by_username(handle text, target uuid) returns void
language sql security invoker set search_path = '' as $$
  select feed_private.request_by_username(handle, target);
$$;

revoke all on function feed_private.assign_username(uuid,text), feed_private.provision_username(),
  feed_private.find_athletes(text), public.find_athletes(text), feed_private.request_by_username(text,uuid),
  public.request_by_username(text,uuid) from public, anon, authenticated;
grant execute on function feed_private.find_athletes(text), public.find_athletes(text),
  feed_private.request_by_username(text,uuid), public.request_by_username(text,uuid) to authenticated;
