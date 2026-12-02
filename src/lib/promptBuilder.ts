import type { DayOfWeek, InjuryStatus, LoggedSession, ProgramExerciseType, ProgramFacility, SessionType, UserProfile, WeekPlan } from '../types'
import type { BasicAnswers } from './basicOnboarding'
import { format } from 'date-fns'
import { WEEK_DAYS_MON, addDays, toLocalISODate } from './weekUtils'
import { summarizeHistory } from './historySummary'
import { getProgramProgress } from './programProgress'
import { ageFromBirthDate } from './dateUtils'
import { buildGoalSection } from './goalPrompt'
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

const STATUS_WORDS: Record<InjuryStatus, string> = { active: 'unchanged', improving: 'improving', worse: 'worse this week' }

function coachRole(profile: UserProfile): string {
  const sport = profile.goal?.sport?.name
  return sport ? `an experienced strength & conditioning coach for ${sport}` : 'an experienced strength coach'
}

function dayLines(selectedDays: DayOfWeek[], weekStart: Date): string {
  return WEEK_DAYS_MON
    .map((day, i) => ({ day, i }))
    .filter(({ day }) => selectedDays.includes(day))
    .map(({ day, i }) => `- ${day} → \`${toLocalISODate(addDays(weekStart, i))}\``)
    .join('\n')
}

function equipmentRule(f: ProgramFacility[]): string | null {
  if (!f.length) return null
  if (f.includes('full-gym')) return '**Equipment:** full gym (free weights, racks, cables, machines).'
  if (f.includes('weights-at-home')) {
    return '**Equipment — home only:** dumbbells and a mat unless my notes say more. No machines, cables or barbell racks.'
  }
  return '**Equipment — bodyweight only:** a mat, no weights, machines or bars. Progress with tempo, range, pauses and single-limb work.'
}

function focusRule(s: PromptScope, profile: UserProfile): string {
  switch (s.strengthFocus) {
    case 'lifts':
      return '**Build the main lifts:** squat, bench press, deadlift and overhead press from my working weights, with accessories that keep push, pull and legs balanced.'
    case 'event':
      return '**Strength supports my event:** short sessions for legs, posterior chain, core and durability; no heavy legs the day before a hard session or long effort.'
    case 'sport': {
      const wants = profile.goal?.sport?.wants ?? []
      return `**Strength for my sport:** Emphasise ${wants.length ? wants.join(' and ') : 'power, strength and resilience'}; no heavy lower-body work within 48 hours before a match.`
    }
    default:
      return `**${s.strengthFocus === 'physique' ? 'Balanced physique' : 'Balanced, full-body development'}:** roughly even weekly volume for push, pull, legs, shoulders and core, each trained twice a week where the days allow. Give each session an honest \`focus\`.`
  }
}

function warmupRule(s: PromptScope): string {
  const gym = s.facilities.includes('full-gym') || !s.facilities.length
  const kit = gym
    ? 'ramp-up sets before the first main lift at about 50%, 70% and 85–90% of the working weight, kg written out (e.g. "10 × 10kg, 6 × 16kg, 3 × 20kg"); in sessions of 45 min or more, up to 5 min on a bike or rower and 1–2 mobility moves first.'
    : 'an easier version of the first exercise (e.g. incline push-ups before push-ups), then ramp-up sets if it is loaded.'
  return `**Warm-up:** \`warmup\` is a one-line summary; \`warmupExercises\` lists 2–4 moves in order, each with a \`prescription\`, on the session's own kit: ${kit} A cool-down is optional (at most two stretches). Warm-up moves aren't logged, so don't repeat them in \`exercises\`.`
}

function bodyLine(profile: UserProfile): string | null {
  const age = ageFromBirthDate(profile.birthDate)
  const parts = [
    profile.sex !== 'other' ? profile.sex : '',
    age !== undefined ? `${age}y` : '',
    profile.heightCm > 0 ? `${profile.heightCm}cm` : '',
    profile.weightKg > 0 ? `${+profile.weightKg.toFixed(1)}kg` : '',
  ].filter(Boolean)
  return parts.length ? parts.join(', ') : null
}

function hasLoggedLifts(sessions: LoggedSession[]): boolean {
  return sessions.some((s) => s.status === 'complete' && s.loggedExercises?.some((e) => e.sets.some((x) => x.completed && x.weightKg != null)))
}

function outputSection(weekStartISO: string, selectedDays: DayOfWeek[], s: PromptScope): string {
  const days = JSON.stringify([...selectedDays].sort((a, b) => WEEK_DAYS_MON.indexOf(a) - WEEK_DAYS_MON.indexOf(b)))
  const types = s.sessionTypes.map((t) => `"${t}"`).join(' | ')
  const work = s.cardio
    ? 'exercises?: PlannedExercise[], workout?: WorkoutItem[], cardioOptions?: ("run" | "row" | "bike" | "swim" | "other")[]'
    : 'exercises: PlannedExercise[]'
  const cardio = s.cardio ? `
WorkoutItem = WorkoutStep | RepeatBlock
WorkoutStep { kind: "step", role: "warmup" | "work" | "recover" | "steady" | "cooldown", end: { by: "time", seconds: number } | { by: "distance", meters: number } | { by: "lap" }, effort: "recovery" | "easy" | "steady" | "marathon" | "threshold" | "interval" | "repetition" | "sprint", target?, recovery?: "stand" | "walk" | "jog", cue? }
RepeatBlock { kind: "repeat", times: number, steps: WorkoutItem[], everySeconds?: number, skipLastRecovery?: boolean }` : ''
  const cardioNote = s.cardio ? `

Cardio is logged by hand in the app, so \`workout\` just describes the session: steps back to back, \`repeat\` blocks for intervals (at most 2 deep), effort words rather than paces, and any explicit pace or split from the plan in \`target\`.` : ''
  return `## Output

One \`\`\`json block, then a short plain-English summary. I paste the JSON straight into the app, so it must parse: strict JSON (no comments, trailing commas or nulls; leave optional fields out), only the fields below, and every \`id\` unique (put the date in session ids, e.g. \`"session-${weekStartISO}-upper"\`). **Metric units only** (weights in kg${s.cardio ? ', distances in m or km' : ''}), converting any lb${s.cardio ? ' or miles' : ''}. Fields without a type are strings.

\`\`\`typescript
WeekPlan { id: "plan-${weekStartISO}", weekStartDate: "${weekStartISO}", availableDays: ${days}, userNotes, createdAt, sessions: PlannedSession[] }
PlannedSession { id, date, dayOfWeek: "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun", type: ${types}, title, focus, estimatedMinutes: number, intensity: "easy" | "moderate" | "hard", warmup, warmupExercises: RoutineItem[], cooldown?, cooldownExercises?: RoutineItem[], ${work} }
RoutineItem { name, prescription, notes? }
PlannedExercise { id, name, coachNotes?, sets: PlannedSet[] }
PlannedSet { reps, rpe?: number, restSeconds: number, suggestedWeightKg?: number, durationSeconds?: number }${cardio}
\`\`\`${cardioNote}`
}

export function buildWeekPlanPrompt(
  selectedDays: DayOfWeek[],
  userNotes: string,
  sessionMinutes: number,
  _existingPlan: WeekPlan | undefined,
  weekStart: Date,
  profile: UserProfile,
  loggedSessions: LoggedSession[],
): string {
  const s = promptScope(profile)
  const weekStartISO = toLocalISODate(weekStart)
  const goalSection = buildGoalSection(profile, weekStart)
  const basic = (profile.goal?.answers as { basic?: BasicAnswers } | undefined)?.basic

  const status = profile.goal?.health.injuryStatus ?? {}
  const niggles = profile.injuries.map((i) => (status[i] ? `${i} (${STATUS_WORDS[status[i]]})` : i))
  const body = bodyLine(profile)
  const progress = getProgramProgress(profile, weekStart)
  const words = basic ? basic.notes.trim().replace(/\s+/g, ' ') : !profile.goal ? profile.fitnessBackground.trim() : ''

  const about = [
    body && `- **Body:** ${body}`,
    !goalSection && `- **Program block:** week ${progress.rawWeek} of ${progress.length}; experience ${profile.experienceLevel ?? 'unknown'}`,
    niggles.length && `- **Niggles to train around:** ${niggles.join('; ')}`,
    profile.program && `- **Coaching style:** ${profile.program.coachingStyle}`,
    words && `- **In my words:** ${words}`,
  ].filter(Boolean).join('\n')

  const sources = ['press-ups', profile.weightKg > 0 && 'body weight', 'experience'].filter(Boolean)
  const history = [
    loggedSessions.some((x) => x.status === 'complete') ? summarizeHistory(loggedSessions) : '',
    hasLoggedLifts(loggedSessions) ? '' : `No lifts logged yet: estimate starting loads from my ${sources.slice(0, -1).join(', ')} and ${sources.at(-1)}, keep them conservative (RPE 6–7), and let the ramp-up sets settle the working weights.`,
  ].filter(Boolean).join('\n\n')

  const rules = [
    niggles.length ? '**Train around my niggles:** change only the exercises that provoke one (variation, range of motion or load) and say what you changed in that exercise\'s `coachNotes`. For one marked "worse this week", go lighter on what loads it. No rehab moves or medical advice.' : '',
    equipmentRule(s.facilities) ?? '',
    focusRule(s, profile),
    '**Progression:** keep last week\'s exercises with the same names (the app matches working weights by name) unless I swapped one or a new block starts, and progress slightly from my working weights. Main compound lift first; most sets at RPE 7–9.',
    '**Straight sets:** superset only when the session won\'t otherwise fit, and only two opposing moves at one station, never the main lift. Put the pair next to each other and say so in `coachNotes`.',
    '**Timed holds** (planks, hangs, wall sits): set `durationSeconds` on each set, `reps: ""`, no weight.',
    s.mobility ? '**Mobility sessions** (`type: "active-recovery"`): one move per exercise, holds as timed sets, a gentle move or two as the warm-up.' : '',
    '**Deloads:** follow the Goal section\'s phase and deload flag; without one, deload (about 40% less volume, RPE ≤ 7) every 4th–6th week or when my history shows fatigue. Say so in the summary.',
    '**Exercise names:** common gym names (e.g. "Romanian Deadlift"), which the app looks up for a movement guide. Variations and cues go in `coachNotes` / `notes`.',
    warmupRule(s),
  ].filter(Boolean)

  const onlyTypes = s.sessionTypes.length === 1
    ? `Every session is \`type: "${s.sessionTypes[0]}"\`.`
    : `Session types: ${s.sessionTypes.map((t) => `\`${t}\``).join(', ')} only.`

  return `# Week plan: ${format(weekStart, 'dd MMM')} – ${format(addDays(weekStart, 6), 'dd MMM yyyy')}

You are ${coachRole(profile)}. Write my training plan for this week from what's below. Don't ask questions: reply with the plan.

## This week
One session on each of these dates:
${dayLines(selectedDays, weekStart) || '- —'}
- About ${sessionMinutes} min a session including the warm-up; set \`estimatedMinutes\` honestly.
- ${onlyTypes}${userNotes.trim() ? `\n- Notes: ${userNotes.trim()}` : ''}
${goalSection ? `
## Goal
${goalSection}
` : ''}${about ? `
## About me
${about}
` : ''}
## Training history
${history}

## Rules
${rules.map((r, i) => `${i + 1}. ${r}`).join('\n')}

${outputSection(weekStartISO, selectedDays, s)}`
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
