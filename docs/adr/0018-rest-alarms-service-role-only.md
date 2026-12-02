# `rest_alarms` has row level security on and no policies, on purpose

Supabase's security check reports `public.rest_alarms` as "RLS enabled, no
policies" (INFO). That is the design, not an omission: the table holds each
athlete's push subscription (the endpoint and keys a push service needs to
reach their phone), and only the `rest-alarm` Edge Function, using the
service-role key, may read or write it (ADR 0004, migration `0007`). The app
never touches the table itself: it arms and cancels alarms by calling the
function, which checks the athlete's token before acting for them.

With RLS on and no policies, `anon` and `authenticated` see no rows and can
change none; the service role bypasses RLS. Migration `0007` also revokes the
table's privileges from both roles, so a policy added by mistake later still
wouldn't open it to the API.

## Consequences

- **Leave the warning.** Adding a "deny all" policy would only silence the
  check; it changes nothing that `anon` or `authenticated` can do.
- **Don't add a client policy** without moving the subscriptions out first:
  a policy that let athletes read their own row would also let anyone with a
  stolen session read that athlete's push keys.
- **The pg_cron ticker** (`rest_alarm_tick`, `rest_alarms_start_ticker`) runs
  as the table owner through `SECURITY DEFINER`, and neither function is
  callable through the API (`0007` revokes `EXECUTE`).
