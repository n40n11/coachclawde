# Pilot analytics: opt-in, pseudonymous, eight events

The pilot study needs a few usage counts, and nothing else. An athlete opts in
with the Settings switch "Take part in the pilot study" (off by default); only
then does the app record anything. Opting in gives them a random participant
id (`crypto.randomUUID()`), saved on their profile so all their devices count
as one participant. Opting out clears it and drops anything still queued;
events already sent stay, as the table can't be read or deleted from the app.

Each event is the participant id, one of eight event types
(`lib/analytics`) and a timestamp. Nothing about the workout, plan or person.
`weekly_checkin_completed` and `feedback_submitted` are defined but nothing
fires them yet: check-ins were removed (#25) and feedback goes to a WhatsApp
group, outside the app. Wire them up when those come back into the app.

## Consequences

- **Offline queue.** Events wait in `localStorage` (`coach-clawde-analytics`)
  and are sent right away, on sign-in, and when the app comes back online or
  to the foreground. An event leaves the queue only once its send succeeds.
- **Deduplication.** The queue never holds the same event twice, and the
  table's primary key is all three fields, with inserts made "on conflict do
  nothing", so a retried send is stored once.
- **Insert-only.** Signed-in users may insert events but not read them; the
  operator reads the table with the service role.
- **Not in demo mode.** Without Supabase (previews, local mode) the switch is
  hidden and nothing is recorded.
- **Onboarding conversion.** New athletes onboard before they can reach
  Settings, so `onboarding_completed` only counts athletes who opted in first.
