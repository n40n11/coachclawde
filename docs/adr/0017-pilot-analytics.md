# Pilot analytics: opt-in, pseudonymous, eight events

Taking part in the pilot study is a condition of using the app with an
account. Onboarding has a required "I agree to take part in the pilot study"
checkbox (`components/onboarding/PilotConsent`, its own block so the basics
form can change around it), and `RequireOnboarded` sends any signed-in athlete
without a participant id back to the form, so testers who joined before this
consent once. Agreeing gives them a random participant id
(`crypto.randomUUID()`) saved on their profile, so all their devices count as
one participant. Settings shows that they're taking part; there's no in-app
way to leave.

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
- **Insert-only, own id only.** Signed-in users may insert events only under
  the participant id on their own profile, and can't read any; the operator
  reads the table with the service role. So the profile has to reach the
  database first: an event recorded alongside a change in the store waits
  for that change's push, which sends the queue after it. The policy is
  tested against real Postgres (PGlite) in `supabase/tests`.
- **Not in demo mode.** Without Supabase (previews, local mode) consent isn't
  asked and nothing is recorded.
- **Onboarding conversion.** Consent and `pilot_enrolled` come with the
  onboarding form, so `onboarding_completed` counts every new athlete who
  finishes it.
