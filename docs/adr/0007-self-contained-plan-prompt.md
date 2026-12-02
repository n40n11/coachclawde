# The plan prompt is self-contained, tailored and bounded

Athlete data lives in each athlete's database account and claude.ai can't
read this repo, so the prompt the app builds carries everything: profile,
injuries, goal, programming rules, the `WeekPlan` schema and a summary of
recent training. `CLAUDE.md` is the full, general reference;
`promptBuilder` cuts it per athlete (`promptScope`), and the two are kept in
sync by hand.

## Consequences

- **Bounded history.** `historySummary` caps every section to a fixed budget
  however much history exists: recent sessions (one line each), current
  working weights (latest top set per lift: the overload anchor), a few PBs,
  clipped pain and general notes from the last two weeks, swaps, and the latest
  reflection. Older raw logs are dropped on purpose; the working weights
  already say where the athlete is.
- **No date maths for Claude.** Each training day is spelled out with its
  exact date (a wrong date lands a session on the wrong day), and the block
  week is measured at the planned week, which may be next week.
- **Tolerant import.** Warm-up and cool-down moves are a guided checklist, so a
  slightly-off shape shouldn't lose them: plain strings and numeric
  prescriptions are coerced into `RoutineItem`s, and entries without a name
  are dropped.
