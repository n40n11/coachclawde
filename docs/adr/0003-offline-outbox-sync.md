# Offline-first sync through an outbox

Workouts are logged in gyms with no signal, so the device is the working copy
and Supabase is the source of truth. A change made on this device and not yet
pushed beats the database; everything else follows the database, deletions
included (#27). Changes wait in an outbox (`lib/outbox`) until a push
succeeds. We picked this over last-write-wins on timestamps because phone
clocks drift and a pull must never undo a set logged offline.

## Consequences

- The store records its own changes; pages never call sync. `pushOnChange`
  pushes about a second after a new entry (#37) and `retryPending` retries when
  the device comes back online or the app returns to the foreground (#34).
- Pushes run one at a time (`oneAtATime`), in the order they were made, so a
  slow earlier autosave can't land after, and overwrite, a newer workout.
- The workout screen keeps no copy of the log: every tap runs against the
  store's current copy (`dispatchWorkout`), so a background pull or quick log
  mid-workout is never overwritten by the next tap.
- The first pull after the outbox shipped seeds it with local records the
  database doesn't have, so nothing unpushed at upgrade time was lost.
- Sign-out clears the store, so one account's data can't leak to the next on a
  shared device. Because of that, a device with an onboarded profile holds the
  signed-in athlete's data: reopening the app shows it at once and pulls in the
  background. Without local data, rendering waits for the pull so the
  onboarding gate doesn't flash for a returning athlete.
- Without Supabase env vars the app runs in single-user local mode and
  `RequireAuth` passes straight through. Sign-in calls throw in local mode
  rather than return silently: the login screen redirects away there, so
  reaching one is a bug, and a silent return would leave a spinner with
  nothing to say.
