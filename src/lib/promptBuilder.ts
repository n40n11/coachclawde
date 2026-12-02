import type { DayOfWeek, LoggedSession, ProgramExerciseType, ProgramFacility, SessionType, UserProfile, WeekPlan } from '../types'
import { format } from 'date-fns'
import { WEEK_DAYS_MON, addDays, toLocalISODate } from './weekUtils'
import { historyForPrompt } from './historySummary'
import { profileForPrompt } from './goalPrompt'
import { trainingSetup } from './trainingSetup'

export interface PromptScope {
  cardio: boolean
  mobility: boolean
  sessionTypes: SessionType[]
  facilities: ProgramFacility[]
  strengthFocus: 'physique' | 'lifts' | 'event' | 'sport' | 'general'
}

export function promptScope(profile: UserProfile): PromptScope {
  const types = profile.program?.exerciseTypes ?? []
  const has = (t: ProgramExerciseType) => types.length === 0 || types.includes(t)
  const mobility = has('mobility')
  const goal = profile.goal
  const strengthFocus: PromptScope['strengthFocus'] =
    goal?.pursuit === 'physique' ? 'physique'
      : goal?.pursuit === 'strength' && goal.strength?.kind === 'lifts' ? 'lifts'
        : goal?.pursuit === 'event' ? 'event'
          : goal?.pursuit === 'sport' ? 'sport'
            : profile.program?.goals.includes('look-great') ? 'physique' : 'general'
  return {
    cardio: false,
    mobility,
    sessionTypes: ['weights', ...(mobility ? ['active-recovery' as const] : [])],
    facilities: trainingSetup(profile).facilities,
    strengthFocus,
  }
}

const ALL: PromptScope = {
  cardio: true, mobility: true, sessionTypes: ['weights', 'cardio', 'active-recovery'],
  facilities: [], strengthFocus: 'general',
}

function dayLines(selectedDays: DayOfWeek[], weekStart: Date): string {
  return WEEK_DAYS_MON
    .map((day, i) => ({ day, i }))
    .filter(({ day }) => selectedDays.includes(day))
    .map(({ day, i }) => `- ${day} → \`${toLocalISODate(addDays(weekStart, i))}\``)
    .join('\n')
}

function schema(weekStartISO: string, selectedDays: DayOfWeek[], s: PromptScope): string {
  const days = JSON.stringify([...selectedDays].sort((a, b) => WEEK_DAYS_MON.indexOf(a) - WEEK_DAYS_MON.indexOf(b)))
  const types = s.sessionTypes.map((t) => `"${t}"`).join(' | ')
  const work = s.cardio
    ? 'exercises?: PlannedExercise[], workout?: WorkoutItem[], cardioOptions?: ("run" | "row" | "bike" | "swim" | "other")[]'
    : 'exercises: PlannedExercise[]'
  const cardio = s.cardio ? `
WorkoutItem = WorkoutStep | RepeatBlock
WorkoutStep { kind: "step", role: "warmup" | "work" | "recover" | "steady" | "cooldown", end: { by: "time", seconds: number } | { by: "distance", meters: number } | { by: "lap" }, effort: "recovery" | "easy" | "steady" | "marathon" | "threshold" | "interval" | "repetition" | "sprint", target?, recovery?: "stand" | "walk" | "jog", cue? }
RepeatBlock { kind: "repeat", times: number, steps: WorkoutItem[], everySeconds?: number, skipLastRecovery?: boolean }` : ''
  return `\`\`\`typescript
WeekPlan { id: "plan-${weekStartISO}", weekStartDate: "${weekStartISO}", availableDays: ${days}, userNotes, createdAt, sessions: PlannedSession[] }
PlannedSession { id, date, dayOfWeek: "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun", type: ${types}, title, focus, estimatedMinutes: number, intensity: "easy" | "moderate" | "hard", warmup, warmupExercises: RoutineItem[], cooldown?, cooldownExercises?: RoutineItem[], ${work} }
RoutineItem { name, prescription, notes? }
PlannedExercise { id, name, coachNotes?, sets: PlannedSet[] }
PlannedSet { reps, rpe?: number, restSeconds: number, suggestedWeightKg?: number, durationSeconds?: number }${cardio}
\`\`\``
}

function outputSection(weekStartISO: string, selectedDays: DayOfWeek[], s: PromptScope): string {
  const cardioNote = s.cardio ? `

Cardio is logged by hand in the app, so \`workout\` just describes the session: steps back to back, \`repeat\` blocks for intervals (at most 2 deep), effort words rather than paces, and any explicit pace or split from the plan in \`target\`.` : ''
  return `## Output

One \`\`\`json block, then a short plain-English summary. I paste the JSON straight into the app, so it must parse: strict JSON (no comments, trailing commas or nulls; leave optional fields out), only the fields below, and every \`id\` unique (put the date in session ids, e.g. \`"session-${weekStartISO}-upper"\`). **Metric units only** (weights in kg${s.cardio ? ', distances in m or km' : ''}), converting any lb${s.cardio ? ' or miles' : ''}. Fields without a type are strings.

${schema(weekStartISO, selectedDays, s)}${cardioNote}`
}

function promptJson(value: object): string {
  const lines = Object.entries(value).map(([k, v]) =>
    Array.isArray(v) && v.some((x) => typeof x === 'object')
      ? `  ${JSON.stringify(k)}: [\n${v.map((x) => `    ${JSON.stringify(x)}`).join(',\n')}\n  ]`
      : `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`)
  return `{\n${lines.join(',\n')}\n}`
}

function constraints(profile: UserProfile, s: PromptScope): string[] {
  return [
    'Follow established exercise science.',
    profile.injuries.length
      ? 'Respect injuries and exercise preferences. For injuries, change only the exercises that aggravate one (lighter if it is worse this week) and say what you changed in that exercise\'s `coachNotes`. No rehab moves or medical advice.'
      : 'Respect exercise preferences.',
    profile.goal?.health.conservative ? 'Respect medical restrictions: the medical flag is not yet cleared, so moderate intensity only, no maximal efforts.' : '',
    'Use recent lifting performance to prescribe working weights and progressive overload. Keep last week\'s exercise names exactly (the app matches working weights by name) unless the user swapped one or a new block starts.',
    'Where performance data is unavailable, prescribe effort targets (rpe) rather than inventing weights.',
    'Account for recent training volume, intensity and recovery, and avoid abrupt increases in workload.',
    'Make conservative assumptions where information is missing.',
    s.mobility
      ? 'Every session is `type: "weights"`, or `"active-recovery"` for mobility; never cardio.'
      : 'Every session is `type: "weights"`; never cardio.',
    s.facilities.length ? 'Use only the equipment in the profile.' : '',
    'Use common gym names for exercises (e.g. "Romanian Deadlift"): the app looks them up for a movement guide. Variations and cues go in `coachNotes`.',
  ].filter(Boolean)
}

export function buildWeekPlanPrompt(
  selectedDays: DayOfWeek[],
  userNotes: string,
  sessionMinutes: number,
  _existingPlan: WeekPlan | undefined,
  weekStart: Date,
  profile: UserProfile,
  loggedSessions: LoggedSession[],
  now: Date = new Date(),
): string {
  const s = promptScope(profile)
  const weekStartISO = toLocalISODate(weekStart)
  const notes = userNotes.trim()

  return `You are Clawde, an evidence-based personal fitness coach.

Generate a personalised seven-day workout programme for ${format(weekStart, 'd MMM')} – ${format(addDays(weekStart, 6), 'd MMM yyyy')} using the user's profile and recent training history.

Optimise for the user's goals, current ability, available equipment, recovery, enjoyment and long-term adherence.

# Constraints
${constraints(profile, s).map((c) => `- ${c}`).join('\n')}

# This week
One session on each of these dates, about ${sessionMinutes} min each including the warm-up; the other days are rest:
${dayLines(selectedDays, weekStart) || '- —'}${notes ? `\n\nThe user's notes for this week (follow them): ${notes}` : ''}

# Output
Each session has a 2–4 move warm-up in \`warmupExercises\` (ramp-up sets before the main lift; warm-ups aren't logged, so don't repeat them in \`exercises\`), then exercises with sets, reps, weights where supported, rest periods, rpe targets and an honest \`estimatedMinutes\`. Timed holds (planks, hangs) set \`durationSeconds\`, \`reps: ""\` and no weight.

Return only JSON conforming to this schema, in one \`\`\`json block: strict JSON (no comments, trailing commas or nulls; omit optional fields), unique ids (date in session ids, e.g. \`"session-${weekStartISO}-upper"\`), weights in kg. Untyped fields are strings.

${schema(weekStartISO, selectedDays, s)}

<user_profile>
${promptJson(profileForPrompt(profile, weekStart))}
</user_profile>

<recent_training_history>
${promptJson(historyForPrompt(loggedSessions, { now }))}
</recent_training_history>`
}

export function buildConvertPlanPrompt(
  planText: string,
  selectedDays: DayOfWeek[],
  weekStart: Date,
  profile: UserProfile,
): string {
  const weekStartISO = toLocalISODate(weekStart)
  const worse = profile.injuries.filter((i) => profile.goal?.health.injuryStatus?.[i] === 'worse')
  const flareUp = worse.length ? `
## Flare-up check
${worse.join('; ')} is worse this week. If anything in the plan loads it heavily, **don't rewrite it**: keep it, start that exercise's \`coachNotes\` (or the session's \`focus\`) with "⚠️", and list it in your summary so I can ask my coach.
` : ''
  return `# Convert my training plan — week of ${format(weekStart, 'dd MMM yyyy')}

Convert this week of my ${profile.goal?.tracker?.source === 'coach' ? 'coach’s ' : profile.goal?.tracker?.source === 'self' ? 'own ' : ''}plan into JSON for my training app, **exactly as written**: don't change exercises, sets, reps, loads or paces, and don't add sessions. Where the plan is vague, pick the closest faithful reading.

## This week
One session on each of these dates:
${dayLines(selectedDays, weekStart) || '- (the days in the plan below, this week)'}

## My plan (pasted)
\`\`\`
${planText.trim() || '(paste your plan here)'}
\`\`\`
${flareUp}
## Filling gaps
- No warm-up in the plan: add a short one (\`warmup\` plus 2–4 \`warmupExercises\`). Leave the cool-down out unless the plan has one.
- Keep distances and times as the plan gives them: \`end: { by: "distance" }\` or \`end: { by: "time" }\`.

${outputSection(weekStartISO, selectedDays, ALL)}`
}

export function buildModifyPlanPrompt(
  lastPlan: WeekPlan,
  changes: string,
  selectedDays: DayOfWeek[],
  weekStart: Date,
  profile: UserProfile,
): string {
  const weekStartISO = toLocalISODate(weekStart)
  const niggles = profile.injuries.length ? `
## Niggles to train around
${profile.injuries.map((i) => `- ${i}${profile.goal?.health.injuryStatus?.[i] === 'worse' ? ' (worse this week: go lighter on what loads it)' : ''}`).join('\n')}
` : ''
  const { createdAt: _created, ...plan } = lastPlan
  void _created
  return `# Modify my training plan — week of ${format(weekStart, 'dd MMM yyyy')}

Below is the plan I followed most recently. Make **only the changes I ask for** and move it onto this week. Keep everything else the same: sessions, exercise names (my working weights are matched by name), sets, reps and weights.

## Change it like this
${changes.trim() || '(describe the changes here)'}

## This week
One session on each of these dates:
${dayLines(selectedDays, weekStart) || '- (the same weekdays as the plan below, this week)'}
${niggles}
## The plan to modify (JSON)
\`\`\`json
${JSON.stringify(plan)}
\`\`\`

${outputSection(weekStartISO, selectedDays, promptScope(profile))}`
}
