# The plan prompt is self-contained, tailored and bounded

Athlete data lives in each athlete's database account and claude.ai can't
read this repo, so the prompt the app builds carries everything: profile,
injuries, goal, the `WeekPlan` schema and recent training. `CLAUDE.md` is the full, general reference;
`promptBuilder` cuts it per athlete (`promptScope`), and the two are kept in
sync by hand.

The week prompt is a short coach brief (role, this week, output) followed by
the athlete's data as JSON in `<user_profile>` and
`<recent_training_history>` tags. The maintainer chose to drop the
constraints list and any named exercises: the schema limits session types,
the profile carries equipment, injuries with their status, and an uncleared
medical flag with its limit written into the value, and everything else is
left to Claude's judgement. There is no written summary to produce, so the
reply is shorter and faster.

## Consequences

- **Bounded history.** `historyForPrompt` gives the last two weeks' sessions
  (at most ten), oldest first, with every completed set, so Claude sees volume
  and effort, not just a top set. Lifts not done in that window keep their
  latest top set as `earlierWorkingWeights` (the overload anchor), with its
  date. Notes are clipped; older raw logs are dropped on purpose.
- **No date maths for Claude.** Each training day is spelled out with its
  exact date (a wrong date lands a session on the wrong day), and the block
  week is measured at the planned week, which may be next week.
- **Tolerant import.** Warm-up and cool-down moves are a guided checklist, so a
  slightly-off shape shouldn't lose them: plain strings and numeric
  prescriptions are coerced into `RoutineItem`s, and entries without a name
  are dropped.
