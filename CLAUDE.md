# Coach Clawde — Workout Tracker

This repo is a workout tracking PWA. Claude generates personalised weekly workout plans from a prompt the app produces.

## Onboarding

Onboarding happens entirely in the app, as one short form
(`src/lib/basicOnboarding.ts`): name, goals (pick any of get stronger, build
muscle, lose fat, or feel fitter and healthier, or "a bit of everything",
which stands alone, means all-round strength and a balanced physique, and is
the default), gender, age, height, weight, how many
press-ups they can do in one go (a rough strength estimate until lifts are
logged), how active they are now,
where they train (gym, home weights, bodyweight), injuries (plus one
"medical/heart condition or pregnant" checkbox that keeps plans moderate until
cleared) and free-text notes. It builds a `GoalProfile` from those answers
(the goals reach the prompt as one combined `goal` statement, e.g. "Get
stronger and build muscle"; building muscle and losing fat together is a recomp) and derives the legacy
profile fields from it. There is no onboarding prompt to answer here.

## Weights-first

Coach Clawde is a **weights-first** app. New plans contain only `weights` and
(when the athlete asked for mobility) `active-recovery` sessions: never
schedule cardio. Athletes log any run, ride or class by hand in the app. The
cardio parts of the schema below (`type: "cardio"`, `workout`, `cardioOptions`)
are kept only so older plans still load, and for "Convert my training plan"
prompts that contain cardio the athlete wrote themselves. The pre-1.1 cardio
code (Run Mode, intervals) is preserved on the `cardio-archive` branch.

## How to Generate a Week Plan

When the user pastes a prompt from the app (generated via Home → Plan → Generate & Open Claude), create a `WeekPlan` JSON matching the schema below and paste it back. The user will import it via Plan → Import Plan from Claude.

The app is **multi-user** and each athlete's data lives in a per-user database (not in this repo), so the pasted prompt is **self-contained**: it embeds the athlete's profile, injuries, goals, program preferences and a *bounded* recent training history. Read those straight from the pasted prompt:

- **Goal, body (sex, age, height, weight), starting point (activity, press-ups), equipment, injuries, coaching style, block week/phase/deload, their own words** → the `<user_profile>` JSON
- **Recent training history** → the `<recent_training_history>` JSON: the last two weeks' sessions with every completed set (kg × reps, or seconds), session RPE, feeling, pain and notes, skips and swaps, plus working weights for lifts not done lately
- **This week's dates & the WeekPlan schema** → the prompt's "This week" and "Output" sections

The prompt is a short coach brief with no rules list and no named exercises:
a role, this week's dates, the output schema and the athlete's data (no name,
dietary notes or raw preference enums). Session types are limited by the
schema, equipment and injuries are in the profile, and an uncleared medical
flag carries its own limit in the profile ("moderate intensity only, no
maximal efforts"). Everything else is left to Claude's coaching judgement,
guided by the rules in this file. It asks for the JSON alone, with no written
summary.

Always apply the Critical Programming Rules below and progressive overload against the current working weights given in the prompt.

The app **tailors each prompt** to the athlete: it only includes the rules,
session types, schema fields and examples that fit what they set up (training
types, equipment, goal). A gym-only lifter's prompt never
mentions cardio (no prompt asks for cardio any more), and a
home athlete's equipment is a hard rule. This file is the full, general
reference; when the prompt is narrower, follow the prompt (e.g. only use the
session types it lists).

### WeekPlan JSON Schema

```typescript
{
  id: string,                     // e.g. "plan-2026-06-16"
  weekStartDate: string,          // ISO date of Monday, e.g. "2026-06-16"
  availableDays: DayOfWeek[],     // ["Mon","Tue","Thu","Sat"]
  userNotes: string,
  createdAt: string,              // ISO timestamp
  sessions: PlannedSession[]
}

PlannedSession {
  id: string,                     // unique, with the date, e.g.
                                  // "session-2026-06-16-upper" (the app also
                                  // scopes ids to their week, so a repeated
                                  // id never matches an old week's log)
  date: string,                   // ISO date
  dayOfWeek: DayOfWeek,
  type: "weights" | "cardio" | "active-recovery",
  title: string,
  focus: string,                  // muscle groups or cardio type
  estimatedMinutes: number,
  intensity: "easy" | "moderate" | "hard",
  warmup: string,                 // REQUIRED: one-line summary of the warm-up
  warmupExercises: RoutineItem[], // REQUIRED: the warm-up, in order, 2–4 moves
                                  // (optional in src/types so pre-v1.0.1 plans
                                  // still load, but every new plan includes it)
  cooldown?: string,              // optional one-line cool-down summary
  cooldownExercises?: RoutineItem[], // optional: at most 2 stretches
  exercises?: PlannedExercise[],  // for weights sessions
  workout?: WorkoutItem[],        // for cardio sessions (structured; see below)
  intervals?: PlannedInterval[],  // LEGACY cardio format — don't write it in
                                  // new plans; the app converts old ones to
                                  // `workout` on import and when it reads them
  cardioOptions?: CardioType[]    // cardio only: modalities the athlete may
                                  // choose between at the start of the session.
                                  // First entry is the default. Drives split
                                  // units (run → /km, row → /500m, swim →
                                  // /100m, bike → km/h). Omit when the modality
                                  // is fixed.
}

// CardioType = "run" | "row" | "bike" | "swim" | "other"

RoutineItem {
  name: string,                   // standard exercise name, e.g. "Leg Swings"
  prescription: string,           // REQUIRED: e.g. "10 each side", "60s",
                                  // "2 × 10", "8 × 12kg, 5 × 18kg"
  notes?: string                  // cue or purpose
}

PlannedExercise {
  id: string,
  name: string,
  coachNotes?: string,
  sets: PlannedSet[]
}

PlannedSet {
  reps: string,                   // e.g. "8-10" or "12" or "AMRAP"
  rpe?: number,                   // 1-10
  restSeconds: number,
  suggestedWeightKg?: number,     // may be a decimal, e.g. 22.5
  durationSeconds?: number        // for TIMED holds (e.g. plank). When set,
                                  // the app shows a stopwatch instead of a
                                  // reps/weight row and `reps` is ignored for
                                  // display — still set reps to "" or the hold
                                  // label. Do NOT give timed exercises a weight.
}

WorkoutItem = WorkoutStep | RepeatBlock

WorkoutStep {
  kind: "step",
  role: "warmup" | "work" | "recover" | "steady" | "cooldown",
  end: { by: "time", seconds: number }      // ends by itself
     | { by: "distance", meters: number }   // athlete presses LAP at the distance
     | { by: "lap" },                       // ends when the athlete presses LAP
  effort: "recovery" | "easy" | "steady" | "marathon" | "threshold"
        | "interval" | "repetition" | "sprint",
  target?: string,                // override the app's pace: "rate 20", "200 W", "12 km/h"
  recovery?: "stand" | "walk" | "jog",   // recover steps
  cue?: string                    // short coaching cue
}

RepeatBlock {
  kind: "repeat",
  times: number,
  steps: WorkoutItem[],           // nest at most 2 deep: 2 × (4 × 400 m)
  everySeconds?: number,          // send-off cycle (swim "on 1:45", EMOM)
  skipLastRecovery?: boolean      // no recovery after the final repetition
}

// Legacy only — kept so old plans load. Don't write it in new plans.
PlannedInterval {
  label: string,
  repeats: number,
  targetPace?: string,
  targetDuration?: string,
  targetDistance?: string,
  restSeconds: number,
  notes?: string
}
```

Run Mode has been removed (1.1): a `cardio` session from an older plan, or
one in a converted plan, is logged by hand in the app. If a converted plan
has cardio, write it as `workout` steps with effort words, exactly as the
athlete's plan describes it.

Besides a fresh week, the planner offers three other ways to plan (the app
shows the one used last first): **last week**, which repeats it in the app
(no prompt) or, if the athlete types changes, sends a **"Modify my training
plan"** prompt (last week's plan as JSON plus the changes the athlete wants:
make only those changes, keep everything else, exercise names included, and
move it onto the new dates), **"Convert my
training plan"** and a **proven program** (a free, published program such as
GZCLP or 5/3/1 for Beginners, recommended from the athlete's onboarding and
built in the app with weights from their logs; the library also holds a few
custom splits such as the Bond Split, which are never the recommendation).
Its session titles start with an emoji: keep them. A proven program can be
"tailored with Claude": that arrives as a normal week prompt whose notes say
"Follow the program …" and list each session. Keep its exercises, sets, reps,
order and loads, and change only an exercise that provokes a niggle (rule 1).

Athletes who follow their own plan paste a **"Convert my training plan"**
prompt. Convert it into a `WeekPlan` exactly as
written: don't reprogram it, and flag anything that loads an injury marked
worse with a "⚠️" in `coachNotes` rather than rewriting it.

## Athlete Data

Everything you need is embedded in the pasted prompt — there is no athlete data
in this repo. Each athlete's profile, plans and logged sessions live in their own
database account.

If a prompt arrives *without* an embedded profile it came from an old build of
the app; ask the athlete to update and regenerate it rather than guessing at
their injuries or working weights.

### Program preferences (`profile.program`)

The athlete sets standing preferences in-app (Program setup). The prompt
doesn't list them raw: it turns them into its session types, equipment rule,
focus rule and coaching style line. For reference, they are:

- `goals` — any of `get-fit`, `get-strong`, `look-great`. Bias the week's
  emphasis accordingly (conditioning vs. heavy strength vs. hypertrophy/aesthetics).
- `exerciseTypes` — any of `weights`, `cardio`, `mobility`. Weights are always
  programmed; `mobility` adds active-recovery days. `cardio` (older profiles)
  is ignored: the app is weights-first.
- `facilities` — any of `yoga-mat`, `weights-at-home`, `full-gym`. Pick exercises
  the athlete can actually do with the equipment available.
- `sports` — legacy (preferred cardio modalities); not used for new plans.
- `daysPerWeek` — roughly how often the athlete wants to train (6 means "6+").
  The prompt's listed training days take precedence for the week itself.
- `coachingStyle` — `supportive`, `balanced` or `intense`. Sets the tone of your
  written summary and how hard you push intensity/RPE targets.

`program.lengthWeeks` (how many weeks the program runs) and `program.startDate`
are **app-managed** — the athlete picks the length during onboarding / in Program
setup, and the app tracks progress and prompts a re-onboard when the block ends.
Never set them in a plan; leave them to the app. The same goes for
`program.muscleProfile` (the Recovery tab's body model, recovery speed and
baseline reset).

The Critical Programming Rules below always override these preferences, and an
uncleared medical flag's limits override the coaching style.

## Critical Programming Rules

These are general, athlete-agnostic rules. Specific medical limits are **not**
hard-coded here — they come from each athlete's own profile (their `injuries`
and `dietaryNotes`), so apply them per-athlete using your own coaching judgement
rather than assuming any particular injury.

1. **TRAIN AROUND NIGGLES, PROPORTIONATELY**: The prompt lists each niggle once, with its saved status. Change only the exercises that provoke it (a different variation, range of motion or load) and train everything else normally; say what you changed once, in that exercise's `coachNotes`. For one marked "worse this week", go lighter on the movements that load it. Don't add rehab or "protective" moves unless asked, and don't give medical or referral advice: the app does that itself, on specific triggers (an uncleared medical flag, a niggle getting worse). With no niggles listed, don't mention injuries at all. An uncleared medical flag (in the Goal section) means moderate intensity and no maximal efforts, whatever the coaching style.
2. **Dietary needs**: they don't change the programming, so the prompt leaves them out. If an athlete mentions one, respect it in any nutrition suggestion.
3. **Progressive overload**: Keep last week's exercises, with the same names, unless the athlete swapped one or a new block starts (working weights are matched by name), and slightly increase volume or intensity vs the previous week's logged data.
4. **BALANCED, FULL-BODY DEVELOPMENT (default goal)**: Unless the athlete says otherwise, program for a balanced physique. Across the week, hit every major muscle group with roughly even volume — push (chest/triceps), pull (back/biceps), legs (quads/hamstrings/glutes/calves), shoulders and core. Don't let any one area dominate. Each individual session should also state its `focus` honestly and cover a coherent group of muscles rather than a random mix. Session shape: 3–6 exercises (up to 7 past beginner), main compound exercise first, most sets 1–3 reps short of failure (RPE 7–9), rest 2–3 min on compound exercises and 60–90 s on isolation work; where the days allow, train each major muscle group at least twice a week.
5. **SUPERSETS ARE OPTIONAL**: Use straight sets by default. Only superset when the session wouldn't fit the time otherwise, and then only opposing muscles at one station (e.g. Dumbbell Bench Press + One-Arm Dumbbell Row on one bench, or Cable Curl + Cable Pushdown on one stack), never the main heavy lift:
   - **Equipment must be easy to alternate between.** Never pair two different machines, or a machine with a bench/rack — the athlete shouldn't have to move across the gym (or tie up a machine others are waiting on) to swap between sets.
   - **Keep it in one contiguous block.** Place the pair adjacent in the `exercises` array and note it in `coachNotes` (e.g. "Superset with the next exercise — alternate sets").
6. **TIMED EXERCISES**: For holds like planks, side planks, dead hangs or wall sits, set `durationSeconds` on each set (and no weight). The app gives the athlete a stopwatch.
7. **PERIODISE ACROSS THE BLOCK**: The profile's `block` gives the week of the athlete's program block. When it also has a `phase` and `deload` flag (computed by the app: Base → Build → Peak → Taper), follow them; they're deliberate and deterministic. Otherwise, deload (~40% less volume, lighter loads, RPE ≤ 7) roughly every 4th–6th week, or sooner if recent history shows fatigue; build through the middle and push a little harder in the final week or two.
8. **FIT THE SESSION LENGTH & DATES**: The prompt gives a target session length and the exact date for each training day. Use those dates verbatim (one session per listed day) and size each session to the target, with an honest `estimatedMinutes`.
9. **SHORT WARM-UP, OPTIONAL COOL-DOWN**: The athlete follows the warm-up move by move in the app, which shows the one-line summary and expands it into a checklist with a movement guide per move. Keep it short and on the session's own equipment: only ramp-up sets have consistent evidence behind them, and cool-downs don't speed recovery.
   - `warmup`: one-line summary. `warmupExercises`: 2–4 moves **in order** (counted in `estimatedMinutes`):
     - **Weights, in a gym**: ramp-up sets before the first main lift, and any later much heavier lift: 2–3 build-up sets with falling reps at ~40–50%, 70% and 85–90% of the working weight, with actual kg in the `prescription` when the working weight is known (e.g. "10 × 10kg, 6 × 16kg, 3 × 20kg"). In sessions of 45 min or more, add up to 5 min easy on a bike or rower first, and 1–2 mobility moves for the joints the session loads.
     - **Weights, at home or bodyweight**: an easier version of the first exercise (e.g. incline push-ups before push-ups), then ramp-up sets if it's loaded, and 1–2 mobility moves in sessions of 45 min or more. No filler like marching on the spot.
     - **Cardio**: the easy warm-up is a timed `workout` step. Drills (Leg Swings, High Knees, Butt Kicks) and 2–4 strides only before runs with fast work; one or two loosening moves before easy runs; no running drills before rowing, cycling or swimming.
     - **Active recovery**: a gentle move or two into the session's first positions.
   - Every move has a `prescription` (reps, sets × reps, time or distance) and, where useful, `notes` with the cue or purpose.
   - `cooldown` + `cooldownExercises` are optional: leave them out unless the session has time to spare, then give at most two 30–60s stretches for the muscles worked.
   - Warm-up moves aren't logged, so don't repeat them in `exercises`.
   The app's prompt (`src/lib/promptBuilder.ts`) carries the same spec plus a worked JSON example. Keep the two in sync.
10. **STANDARD EXERCISE NAMES**: Name every exercise and warm-up/cool-down move with its common gym name (e.g. "Dumbbell Bench Press", "Romanian Deadlift", "Cat Stretch"). The app matches names against an exercise library (free-exercise-db) to show a movement guide, with a YouTube search as backup. Put variations and cues in `coachNotes` / `notes`, not the name. Stick to well-known exercises that fit the athlete's equipment: no hybrids or novelty moves.
11. **PRESCRIBE ONLY WHAT CAN BE MEASURED**: The prompt's "Runs with" line says what the athlete measures with. With a phone only (or unknown), end reps by **time**, never by distance. Distance reps need a GPS watch or a track; on a treadmill give speeds in km/h as `target`. Cardio always goes in `workout`, not `intervals`.
12. **STRICT JSON OUTPUT**: The athlete pastes the JSON straight into the app. Output strict JSON (no comments, trailing commas or nulls — omit optional fields instead), only schema fields, exact enum values, and unique ids across sessions and exercises.
13. **METRIC ONLY**: Weights in kg, distances in m or km, paces per km, speeds in km/h, even when the athlete's notes or pasted plan use lb or miles (convert them). In text, put the number right before its unit ("8 × 12kg", "5 km", "4:45/km"); numeric fields are plain numbers. The athlete picks kg/lb and km/mi in Settings and the app converts for display.

## Session Export

Logged sessions sync automatically to each athlete's database account (Supabase).
Nothing is committed to this repo — there is no export step to run, and no
workout data should ever be added here.

---

# Changing the app's code

Everything above is about *generating workout plans* — the common request, which
needs no code changes. When (and only when) a task actually changes the app's
**code**, read **[`docs/DEVELOPING.md`](docs/DEVELOPING.md)** first: the
workflow every change follows, then the stack, commands, file map and
conventions. It's kept out of this file so plan-generation sessions don't pay
for it on every load.
