# Older stored data is adapted when it's read

Plans and logs live in the database and in installed apps' local caches, and
both outlive app versions. Rather than migrating stored JSON, every plan and
log passes through read-time adapters (`readPlan`, `readAll` in the store),
which are deterministic and idempotent so local and synced copies always agree.

## Consequences

- **Week-scoped session ids** (`planIds`). Logs point at planned sessions by
  id, and Claude reuses names like `session-mon-upper` every week, so a new
  week's session could look "already done" from an old log and vanish from
  Home. Every session id gets its plan's week as a suffix
  (`session-mon-upper--2026-10-05`) and in-week duplicates a counter; stored
  plans and logs are re-linked the same way when read, so history stays
  attached.
- **Legacy cardio** `intervals[]` are converted to a structured `workout` when
  read, so plans from before 1.1 still load.
- **Gender.** Before "Other" was saved as `'other'` it was saved as no answer,
  and the form has always shown no answer to a returning athlete as Other.
- **Exercise ratings.** Workouts used to be rated once (`feelings`); now each
  exercise can be (`LoggedExercise.feel`). An old session rating stays a
  session rating: `lib/exerciseFeel` never spreads it onto the exercises, since
  how a whole workout felt says nothing about one lift.
