alter table public.workout_posts add column show_details boolean not null default true;
grant insert (show_details), update (show_details) on public.workout_posts to authenticated;

create or replace function feed_private.post_completed_workout()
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
    (author_id, session_id, author_name, title, duration_seconds, caption, worked_out_with, tagged_friends, show_details)
  values (
    new.user_id, new.id,
    coalesce(nullif(left(btrim(post->>'authorName'), 100), ''), 'Athlete'),
    coalesce(nullif(left(btrim(post->>'title'), 160), ''), 'Workout'),
    duration,
    coalesce(left(btrim(post->>'caption'), 280), ''),
    coalesce(left(btrim(companions->>'others'), 160), ''),
    coalesce(companions->'friends', '[]'),
    post->'showDetails' is distinct from 'false'::jsonb
  )
  on conflict (author_id, session_id) do nothing;
  return null;
end;
$$;

create or replace function feed_private.shared_workout_summary(author uuid, workout text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', p.title, 'date', l.date, 'duration_seconds', p.duration_seconds,
    'exercises', coalesce((
      select jsonb_agg(jsonb_build_object('name', ex->>'name', 'sets', done.total)
        || case when p.show_details then jsonb_build_object('details', done.details) else '{}'::jsonb end
        order by position)
      from jsonb_array_elements(case when jsonb_typeof(l.session->'loggedExercises') = 'array'
        then l.session->'loggedExercises' else '[]'::jsonb end) with ordinality as exercises(ex, position)
      cross join lateral (
        select count(*) as total, coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
          'weight_kg', case when jsonb_typeof(s->'weightKg') = 'number' and (s->>'weightKg')::numeric > 0 then s->'weightKg' end,
          'reps', case when jsonb_typeof(s->'actualReps') = 'number' then s->'actualReps' end,
          'seconds', case when jsonb_typeof(s->'actualSeconds') = 'number' then s->'actualSeconds' end
        )) order by n), '[]'::jsonb) as details
        from jsonb_array_elements(case when jsonb_typeof(ex->'sets') = 'array'
          then ex->'sets' else '[]'::jsonb end) with ordinality as sets(s, n)
        where s->>'completed' = 'true' and s->>'skipped' is distinct from 'true'
      ) done
      where ex->>'name' is not null
    ), '[]'::jsonb)
  )
  from public.workout_posts p join public.logged_sessions l on l.id = p.session_id and l.user_id = p.author_id
  where p.author_id = author and p.session_id = workout and l.status = 'complete'
    and feed_private.can_read_athlete(author);
$$;
