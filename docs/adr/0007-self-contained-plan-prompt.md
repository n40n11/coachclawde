# The plan prompt is self-contained, tailored and bounded

Athlete data lives in each athlete's database account and claude.ai can't
read this repo, so the prompt the app builds carries everything: profile,
injuries, goal, the app's constraints, the `WeekPlan` schema and recent
training. `CLAUDE.md` is the full, general reference;
`promptBuilder` cuts it per athlete (`promptScope`), and the two are kept in
sync by hand.

The week prompt is a short coach brief (role, constraints, this week, output)
followed by the athlete's data as JSON in `<user_profile>` and
`<recent_training_history>` tags. It states only what Claude can't infer: the
app's own rules (dates, session types, equipment, exercise names matched by
name, timed holds, the uncleared medical flag, how to treat niggles) and the
data. General coaching knowledge (deloads, rest periods, RPE ranges, warm-up
content, supersets) is left to Claude, and there is no written summary to
produce, so the reply is shorter and faster.

## Consequences

- **Bounded history.** `historyForPrompt` gives the last two weeks' sessions
  (at most ten), oldest first, with every completed set, so Claude sees volume
  and effort, not just a top set. Lifts not done in that window keep their
  latest top set as `earlierWorkingWeights` (the overload anchor), with its
  date. Notes are clipped; older raw logs are dropped on purpose.
- **Effort targets before data.** With no logged weight for an exercise,
  Claude prescribes RPE rather than guessing a load; the first sessions set the
  working weights.
- **No date maths for Claude.** Each training day is spelled out with its
  exact date (a wrong date lands a session on the wrong day), and the block
  week is measured at the planned week, which may be next week.
- **Tolerant import.** Warm-up and cool-down moves are a guided checklist, so a
  slightly-off shape shouldn't lose them: plain strings and numeric
  prescriptions are coerced into `RoutineItem`s, and entries without a name
  are dropped.
