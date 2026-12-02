-- ---------------------------------------------------------------------------
-- 0009_lock_down_definer_functions — clear the Supabase security check's
-- "SECURITY DEFINER function callable by anon / signed-in users" warnings.
--
-- Supabase grants EXECUTE on every new function in `public` to `anon` and
-- `authenticated`, so these two were reachable at /rest/v1/rpc/<name>:
--
--   handle_new_user()  the `on_auth_user_created` trigger on auth.users
--                      (0001, 0003) that gives a new account its profile row.
--   rls_auto_enable()  the `ensure_rls` event trigger that turns on row level
--                      security for every new table in `public`. Supabase
--                      created it with the project; it isn't in these
--                      migrations, so it's revoked only where it exists.
--
-- Neither is meant to be called directly. Triggers and event triggers don't
-- check EXECUTE when they fire, so both keep working: a new account still
-- gets its profile, and a new table still gets RLS. They stay in `public`
-- because moving them would mean recreating both triggers.
--
-- Safe to apply at any time: the app never calls either function.
-- ---------------------------------------------------------------------------
revoke execute on function public.handle_new_user() from public, anon, authenticated;

do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;
