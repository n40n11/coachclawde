# Working weights come from the athlete's own logs, not from Claude

The strength engine (`lib/strengthEngine`, Release A of spec CC-SE-001)
recommends each set's weight from the athlete's own logged sets, with no
model call. Claude still chooses exercises, sets, reps, RPE and rest.

- **Applied when the workout is shown, never saved.** `lib/loadEnrichment`
  replaces `suggestedWeightKg` on the copy of the plan the Session page shows.
  Stored plans and logs are never rewritten, so saved plans load as before,
  a prescription never becomes evidence, and switching the engine off is
  instant. Workout logic (`activeWorkout`) still reads the stored plan.
- **Evidence is the same exercise, by name.** The app has no exercise
  catalogue or equipment keys, so the exercise id is the normalised name and
  variants stay separate. `lib/exerciseLoad` classifies names into load
  semantics and equipment grids; anything it doesn't recognise, plus
  bodyweight, assisted, weighted, banded, Smith-machine and timed work, keeps
  its existing behaviour.
- **No invented RIR.** Logged sets carry no reps-in-reserve, so the Epley
  path (`S = load × (1 + (reps + RIR)/30)`) only runs for observations that
  have one. Without it the engine reuses the most recent load that met at
  least the target reps, takes one grid step down after missed reps, and
  otherwise asks for calibration. It never goes above a recent comparable
  load. Until sets record RIR, this means weights hold at the
  last successful load: the engine adds no progression of its own, and
  Claude's warm-up text can still name the plan's heavier weight. The
  maintainer chose to ship it on regardless (December 2026). Pain notes on a session block the lifts in it; an uncleared medical
  flag or a niggle marked worse is reported as `escalation_blocked`.
- **Rounding only goes down.** The greatest available load at or below the
  candidate; below the smallest load the result is empty, never the bar.
- **Proven programs keep their own weights.** Their sessions (`tpl-` ids)
  follow the published progression in `lib/programTemplates`.
- **One switch, four modes.** `VITE_STRENGTH_ENGINE`: `off` (as before),
  `shadow` (default: the engine predicts every set but the workout shows
  Claude's weights unchanged), `assist` (the engine's weight when it has one,
  otherwise Claude's, except after pain, missed reps or a load below the
  smallest available) and `full` (the week prompt stops asking for weights,
  and sets without evidence show none). The maintainer chose `shadow` as the
  default (December 2026) to compare the engine with Claude and with what
  athletes lift before letting it change anything.
- **Every ticked set keeps both predictions.** `weightPredictions` saves
  Claude's `suggestedWeightKg` from the stored plan as `plannedWeightKg` and
  the engine's `recommendedLoadKg`, as shown at that moment, as
  `engineWeightKg`, next to the `weightKg` actually lifted. That's why the
  prompt keeps asking Claude for weights outside `full`: the three can be
  compared later. Older sets have neither field.
- **Later estimators plug in behind direct history.** `Estimator` entries
  (exercise transfer, population models) run only when direct history has no
  answer, and only when validated and enabled; otherwise their output is kept
  in `shadow` and never shown.

The numbers (42-day window, 14-day half-life, RIR and rep ranges, equipment
grids) are engineering defaults in `lib/coachingConfig` (ADR 0011), not
fitted values.
