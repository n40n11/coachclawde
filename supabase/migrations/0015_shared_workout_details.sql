grant update (caption) on public.workout_posts to authenticated;
create policy "edit own workout caption" on public.workout_posts for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));

create function feed_private.shared_workout_summary(author uuid, workout text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', p.title, 'date', l.date, 'duration_seconds', p.duration_seconds,
    'exercises', coalesce((
      select jsonb_agg(jsonb_build_object('name', ex->>'name', 'sets', (
        select count(*) from jsonb_array_elements(case when jsonb_typeof(ex->'sets') = 'array'
          then ex->'sets' else '[]'::jsonb end) as s
        where s->>'completed' = 'true' and s->>'skipped' is distinct from 'true'
      )) order by position)
      from jsonb_array_elements(case when jsonb_typeof(l.session->'loggedExercises') = 'array'
        then l.session->'loggedExercises' else '[]'::jsonb end) with ordinality as exercises(ex, position)
      where ex->>'name' is not null
    ), '[]'::jsonb)
  )
  from public.workout_posts p join public.logged_sessions l on l.id = p.session_id and l.user_id = p.author_id
  where p.author_id = author and p.session_id = workout and l.status = 'complete'
    and feed_private.can_read_athlete(author);
$$;

create function public.shared_workout_summary(author uuid, workout text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select feed_private.shared_workout_summary(author, workout);
$$;
revoke all on function feed_private.shared_workout_summary(uuid, text), public.shared_workout_summary(uuid, text) from public, anon;
grant execute on function feed_private.shared_workout_summary(uuid, text), public.shared_workout_summary(uuid, text) to authenticated;
