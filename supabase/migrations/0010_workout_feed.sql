create schema if not exists feed_private;
revoke all on schema feed_private from public, anon, authenticated;
grant usage on schema feed_private to authenticated;

create table public.feed_invites (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code uuid not null unique default gen_random_uuid()
);

create table public.feed_friends (
  user_a uuid not null references auth.users (id) on delete cascade,
  user_b uuid not null references auth.users (id) on delete cascade,
  name_a text not null,
  name_b text not null,
  primary key (user_a, user_b),
  check (user_a < user_b)
);

create index feed_friends_user_b_idx on public.feed_friends (user_b);

create table public.workout_posts (
  author_id uuid not null,
  session_id text not null,
  author_name text not null check (char_length(author_name) between 1 and 100),
  title text not null check (char_length(title) between 1 and 160),
  duration_seconds integer check (duration_seconds >= 0),
  caption text not null default '' check (char_length(caption) <= 280),
  created_at timestamptz not null default now(),
  primary key (author_id, session_id),
  foreign key (author_id, session_id) references public.logged_sessions (user_id, id) on delete cascade
);

create index workout_posts_created_idx on public.workout_posts (created_at desc, author_id, session_id);

alter table public.feed_invites enable row level security;
alter table public.feed_friends enable row level security;
alter table public.workout_posts enable row level security;

revoke all on public.feed_invites, public.feed_friends, public.workout_posts from public, anon, authenticated;
grant select, insert (user_id) on public.feed_invites to authenticated;
grant select, delete on public.feed_friends to authenticated;
grant select, delete on public.workout_posts to authenticated;
grant insert (author_id, session_id, author_name, title, duration_seconds, caption)
  on public.workout_posts to authenticated;

create policy "read own invite" on public.feed_invites for select to authenticated
  using (user_id = (select auth.uid()));
create policy "create own invite" on public.feed_invites for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "read own friendships" on public.feed_friends for select to authenticated
  using ((select auth.uid()) in (user_a, user_b));
create policy "remove own friendships" on public.feed_friends for delete to authenticated
  using ((select auth.uid()) in (user_a, user_b));

create policy "read own and friends' posts" on public.workout_posts for select to authenticated
  using (
    author_id = (select auth.uid())
    or exists (
      select 1 from public.feed_friends
      where user_a = least(author_id, (select auth.uid()))
        and user_b = greatest(author_id, (select auth.uid()))
    )
  );

create policy "share a completed workout" on public.workout_posts for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.logged_sessions
      where user_id = (select auth.uid()) and id = session_id and status = 'complete'
    )
  );

create policy "remove own workout post" on public.workout_posts for delete to authenticated
  using (author_id = (select auth.uid()));

create function feed_private.connect_friend(invite_code uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  friend uuid;
  a uuid;
  b uuid;
begin
  if caller is null then
    raise exception 'Sign in to connect with friends.';
  end if;

  delete from public.feed_invites
  where code = invite_code and user_id <> caller
  returning user_id into friend;

  if friend is null then
    raise exception 'Invite code is invalid, already used, or belongs to you.';
  end if;

  a := least(caller, friend);
  b := greatest(caller, friend);
  insert into public.feed_friends (user_a, user_b, name_a, name_b)
  values (
    a, b,
    coalesce((select nullif(left(btrim(name), 100), '') from public.profiles where id = a), 'Athlete'),
    coalesce((select nullif(left(btrim(name), 100), '') from public.profiles where id = b), 'Athlete')
  )
  on conflict (user_a, user_b) do nothing;
end;
$$;

create function public.connect_feed_friend(invite_code uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select feed_private.connect_friend(invite_code);
$$;

revoke execute on function feed_private.connect_friend(uuid), public.connect_feed_friend(uuid)
  from public, anon, authenticated;
grant execute on function feed_private.connect_friend(uuid), public.connect_feed_friend(uuid)
  to authenticated;
