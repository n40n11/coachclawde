alter table public.workout_posts
  add column worked_out_with text not null default '' check (char_length(worked_out_with) <= 160),
  add column tagged_friends jsonb not null default '[]' check (jsonb_typeof(tagged_friends) = 'array');

grant insert (worked_out_with, tagged_friends) on public.workout_posts to authenticated;

create function feed_private.resolve_workout_tags()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', friend.id, 'name', friend.name)
                            order by friend.name, friend.id), '[]'::jsonb)
  into new.tagged_friends
  from (
    select user_b as id, name_b as name from public.feed_friends where user_a = new.author_id
    union all
    select user_a as id, name_a as name from public.feed_friends where user_b = new.author_id
  ) friend
  where exists (
    select 1
    from jsonb_array_elements(
      case when jsonb_typeof(new.tagged_friends) = 'array' then new.tagged_friends else '[]'::jsonb end
    ) tag
    where tag->>'id' = friend.id::text
  );
  return new;
end;
$$;

create trigger resolve_workout_tags before insert on public.workout_posts
for each row execute function feed_private.resolve_workout_tags();

create function feed_private.post_completed_workout()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  post jsonb := new.session->'feedPost';
  companions jsonb := new.session->'companions';
  duration integer;
begin
  if new.status <> 'complete' or jsonb_typeof(post) is distinct from 'object' then
    return null;
  end if;
  if tg_op = 'UPDATE' and old.status = 'complete' then
    return null;
  end if;

  if jsonb_typeof(post->'durationSeconds') = 'number' then
    duration := least(2147483647, greatest(0, (post->>'durationSeconds')::numeric))::integer;
  end if;

  insert into public.workout_posts
    (author_id, session_id, author_name, title, duration_seconds, caption, worked_out_with, tagged_friends)
  values (
    new.user_id, new.id,
    coalesce(nullif(left(btrim(post->>'authorName'), 100), ''), 'Athlete'),
    coalesce(nullif(left(btrim(post->>'title'), 160), ''), 'Workout'),
    duration,
    coalesce(left(btrim(post->>'caption'), 280), ''),
    coalesce(left(btrim(companions->>'others'), 160), ''),
    coalesce(companions->'friends', '[]')
  )
  on conflict (author_id, session_id) do nothing;
  return null;
end;
$$;

create trigger post_completed_workout after insert or update on public.logged_sessions
for each row execute function feed_private.post_completed_workout();

revoke execute on function feed_private.resolve_workout_tags(), feed_private.post_completed_workout()
from public, anon, authenticated;
