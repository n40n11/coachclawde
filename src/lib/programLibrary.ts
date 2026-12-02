import type { RoutineItem } from '../types'
import type { ActivityLevel } from './basicOnboarding'

export type ProgramKit = 'barbell' | 'dumbbells' | 'bodyweight'
export type ProgramFocus = 'strength' | 'muscle' | 'health'

export const KIT_LABEL: Record<ProgramKit, string> = { barbell: 'Gym', dumbbells: 'Dumbbells', bodyweight: 'Bodyweight' }

export interface TemplateExercise {
  name: string
  sets: string
  rest: number
  step?: number
  rpe?: number
  wave?: boolean
  note?: string
}

export interface TemplateDay {
  key: string
  emoji: string
  title: string
  focus: string
  minutes: number
  mobility: RoutineItem[]
  exercises: TemplateExercise[]
}

export interface ProgramTemplate {
  id: string
  name: string
  author: string
  source?: string
  summary: string
  provenance: string
  progression: string
  kit: ProgramKit
  focus: ProgramFocus[]
  activity: ActivityLevel[]
  days: { ideal: number; min: number; max: number }
  minutes: number
  maxEffort: boolean
  balanced: boolean
  olderAdults?: boolean
  custom?: boolean
  phases?: number[]
  workouts: TemplateDay[]
}

const ex = (name: string, sets: string, rest: number, more: Partial<TemplateExercise> = {}): TemplateExercise => ({ name, sets, rest, ...more })

const LEGS: RoutineItem = { name: 'Leg Swings', prescription: '10 each side', notes: 'Front to back, then side to side' }
const ARMS: RoutineItem = { name: 'Arm Circles', prescription: '10 each way', notes: 'Small circles growing bigger' }
const OPEN_BOOK: RoutineItem = { name: 'Open Book', prescription: '6 each side', notes: 'Thoracic rotation' }
const PULL_APART: RoutineItem = { name: 'Band Pull-Apart', prescription: '2 × 15', notes: 'Wakes up the upper back before pressing' }
const SUPERSET = 'Superset with the next exercise: go straight into it, then rest.'
const LATERALS = [
  ex('Seated Lateral Raise', '3x15', 15, { step: 1, rpe: 8, note: SUPERSET }),
  ex('Standing Lateral Raise', '3x15', 60, { step: 1, rpe: 9, note: 'Heavy half of the superset. A little body English is fine; control the lowering.' }),
]
const ARMS_SUPERSET = [
  ex('Cable Bicep Curl', '3x15', 15, { step: 2.5, rpe: 8, note: SUPERSET }),
  ex('Tricep Pushdown', '3x15', 60, { step: 2.5, rpe: 8, note: 'Elbows pinned to your sides.' }),
]
const AMRAP = 'Last set: as many reps as you can, stopping 1–2 reps short of failure.'

export const PROGRAM_LIBRARY: ProgramTemplate[] = [
  {
    id: 'bbr',
    name: 'r/Fitness Basic Beginner Routine',
    author: 'r/Fitness wiki',
    source: 'https://thefitness.wiki/routines/r-fitness-basic-beginner-routine/',
    summary: 'Six barbell lifts over two alternating workouts, adding weight every session.',
    provenance: 'The r/Fitness wiki’s default first program for complete beginners. Run it for up to 3 months, then move on.',
    progression: 'Add 1.25kg to upper-body lifts and 2.5kg to squat and deadlift each time you hit every rep. Under 15 total reps on a lift: take 10% off it next time.',
    kit: 'barbell',
    focus: ['strength'],
    activity: ['sitting', 'light'],
    days: { ideal: 3, min: 2, max: 4 },
    minutes: 45,
    maxEffort: true,
    balanced: false,
    workouts: [
      { key: 'a', emoji: '🦵', title: 'Workout A', focus: 'Back, chest, legs', minutes: 45, mobility: [LEGS], exercises: [
        ex('Barbell Row', '3x5+', 150, { step: 1.25, note: AMRAP }),
        ex('Barbell Bench Press', '3x5+', 150, { step: 1.25, note: AMRAP }),
        ex('Barbell Squat', '3x5+', 180, { step: 2.5, note: AMRAP }),
      ] },
      { key: 'b', emoji: '🏋️', title: 'Workout B', focus: 'Back, shoulders, posterior chain', minutes: 45, mobility: [LEGS], exercises: [
        ex('Chin-Up', '3x5+', 150, { note: `${AMRAP} Use a lat pulldown if you can't do 5 yet.` }),
        ex('Overhead Press', '3x5+', 150, { step: 1.25, note: AMRAP }),
        ex('Deadlift', '3x5+', 180, { step: 2.5, note: AMRAP }),
      ] },
    ],
  },
  {
    id: 'wendler531',
    name: '5/3/1 for Beginners',
    author: 'Jim Wendler',
    source: 'https://thefitness.wiki/routines/5-3-1-for-beginners/',
    summary: 'Three full-body days on a 3-week wave from a training max, plus push, pull and core accessories.',
    provenance: 'A free variant of 5/3/1, one of the most widely run strength programs. Slower, steadier progress than session-to-session programs.',
    progression: 'Weights come from a training max (90% of your best estimated single). Each 3-week wave goes 5s, 3s, then 5/3/1; your top sets push the training max up.',
    kit: 'barbell',
    focus: ['strength'],
    activity: ['3x+'],
    days: { ideal: 3, min: 3, max: 3 },
    minutes: 60,
    maxEffort: true,
    balanced: true,
    workouts: [
      { key: 'd1', emoji: '🦵', title: 'Squat & Bench', focus: 'Legs, chest, full body', minutes: 60, mobility: [LEGS], exercises: [
        ex('Barbell Squat', '', 180, { wave: true }),
        ex('Barbell Bench Press', '', 150, { wave: true }),
        ex('Dips', '5x10', 60, { note: '50–100 reps in total, any set split.' }),
        ex('Chin-Up', '5x5-10', 60, { note: '50–100 reps in total; lat pulldown works too.' }),
        ex('Hanging Leg Raise', '5x10', 60),
      ] },
      { key: 'd2', emoji: '🏋️', title: 'Deadlift & Press', focus: 'Posterior chain, shoulders', minutes: 60, mobility: [LEGS, ARMS], exercises: [
        ex('Deadlift', '', 180, { wave: true }),
        ex('Overhead Press', '', 150, { wave: true }),
        ex('Push-Up', '5x10-20', 60, { note: '50–100 reps in total.' }),
        ex('One-Arm Dumbbell Row', '5x10', 60, { step: 2 }),
        ex('Bulgarian Split Squat', '4x10', 60),
      ] },
      { key: 'd3', emoji: '💪', title: 'Bench & Squat', focus: 'Chest, legs, full body', minutes: 60, mobility: [ARMS], exercises: [
        ex('Barbell Bench Press', '', 150, { wave: true }),
        ex('Barbell Squat', '', 180, { wave: true }),
        ex('Dips', '5x10', 60, { note: '50–100 reps in total.' }),
        ex('Lat Pulldown', '5x10', 60, { step: 2.5 }),
        ex('Ab Roller', '5x10', 60),
      ] },
    ],
  },
  {
    id: 'gzclp',
    name: 'GZCLP',
    author: 'Cody LeFever',
    source: 'https://thefitness.wiki/routines/gzclp/',
    summary: 'Four rotating workouts, each a heavy main lift, a volume lift and back work.',
    provenance: 'A free linear progression from the GZCL method, recommended by the r/Fitness wiki for its balanced exercise choice.',
    progression: 'Add 2.5kg to bench and press, 5kg to squat and deadlift each session. Miss the reps on a main lift: go to 6 × 2, then 10 × 1. Back work goes up when the last set reaches 25.',
    kit: 'barbell',
    focus: ['strength'],
    activity: ['1-2x', '3x+'],
    days: { ideal: 3, min: 3, max: 4 },
    minutes: 60,
    maxEffort: true,
    balanced: true,
    workouts: [
      { key: 'd1', emoji: '🦵', title: 'Day 1: Squat', focus: 'Legs, chest, back', minutes: 60, mobility: [LEGS], exercises: [
        ex('Barbell Squat', '5x3+', 210, { step: 5, note: `Main lift. ${AMRAP}` }),
        ex('Barbell Bench Press', '3x10', 150, { step: 2.5, note: 'Volume lift.' }),
        ex('Lat Pulldown', '3x15+', 75, { step: 2.5 }),
      ] },
      { key: 'd2', emoji: '🙌', title: 'Day 2: Overhead Press', focus: 'Shoulders, posterior chain, back', minutes: 60, mobility: [ARMS], exercises: [
        ex('Overhead Press', '5x3+', 210, { step: 2.5, note: `Main lift. ${AMRAP}` }),
        ex('Deadlift', '3x10', 150, { step: 5, note: 'Volume lift.' }),
        ex('One-Arm Dumbbell Row', '3x15+', 75, { step: 2 }),
      ] },
      { key: 'd3', emoji: '💪', title: 'Day 3: Bench Press', focus: 'Chest, legs, back', minutes: 60, mobility: [ARMS], exercises: [
        ex('Barbell Bench Press', '5x3+', 210, { step: 2.5, note: `Main lift. ${AMRAP}` }),
        ex('Barbell Squat', '3x10', 150, { step: 5, note: 'Volume lift.' }),
        ex('Lat Pulldown', '3x15+', 75, { step: 2.5 }),
      ] },
      { key: 'd4', emoji: '🏋️', title: 'Day 4: Deadlift', focus: 'Posterior chain, shoulders, back', minutes: 60, mobility: [LEGS], exercises: [
        ex('Deadlift', '5x3+', 210, { step: 5, note: `Main lift. ${AMRAP}` }),
        ex('Overhead Press', '3x10', 150, { step: 2.5, note: 'Volume lift.' }),
        ex('One-Arm Dumbbell Row', '3x15+', 75, { step: 2 }),
      ] },
    ],
  },
  {
    id: 'fierce5',
    name: 'Fierce 5 Novice',
    author: 'davisj3537 (Bodybuilding.com forums)',
    source: 'https://www.liftvault.com/programs/strength/fierce-5/',
    summary: 'Two alternating full-body workouts: five strength lifts plus arm, calf and core work.',
    provenance: 'A long-running free beginner program aimed at building muscle and looking better while getting stronger.',
    progression: 'Add 1.25kg to upper-body lifts and 2.5kg to lower-body lifts once you hit every rep. Miss reps two sessions running: drop that lift 10–15% and rebuild. Accessories: add reps, then weight.',
    kit: 'barbell',
    focus: ['muscle'],
    activity: ['light', '1-2x'],
    days: { ideal: 3, min: 2, max: 4 },
    minutes: 60,
    maxEffort: false,
    balanced: true,
    workouts: [
      { key: 'a', emoji: '🦵', title: 'Workout A', focus: 'Legs, chest, back, arms', minutes: 60, mobility: [LEGS], exercises: [
        ex('Barbell Squat', '3x5', 180, { step: 2.5 }),
        ex('Barbell Bench Press', '3x5', 150, { step: 1.25 }),
        ex('Barbell Row', '3x8', 120, { step: 1.25, note: 'Pendlay style: from the floor each rep.' }),
        ex('Face Pull', '3x10', 75, { step: 2.5 }),
        ex('Standing Calf Raise', '2x15', 60, { step: 2.5 }),
        ex('Triceps Pushdown', '2x10', 60, { step: 2.5 }),
      ] },
      { key: 'b', emoji: '🙌', title: 'Workout B', focus: 'Legs, shoulders, back, arms', minutes: 60, mobility: [LEGS, ARMS], exercises: [
        ex('Front Squat', '3x5', 180, { step: 2.5 }),
        ex('Overhead Press', '3x5', 150, { step: 1.25 }),
        ex('Romanian Deadlift', '3x8', 120, { step: 2.5 }),
        ex('Lat Pulldown', '3x8', 90, { step: 2.5 }),
        ex('Cable Crunch', '2x15', 60, { step: 2.5 }),
        ex('Dumbbell Bicep Curl', '2x10', 60, { step: 1 }),
      ] },
    ],
  },
  {
    id: 'phul',
    name: 'PHUL',
    author: 'Brandon Campbell',
    source: 'https://www.muscleandstrength.com/workouts/phul-workout',
    summary: 'Power Hypertrophy Upper Lower: two heavy days and two muscle-building days.',
    provenance: 'A popular free 4-day upper/lower split mixing low-rep strength work with 8–12 rep size work.',
    progression: 'Work up through each rep range: when every set reaches the top of the range, add weight next time.',
    kit: 'barbell',
    focus: ['strength', 'muscle'],
    activity: ['3x+'],
    days: { ideal: 4, min: 4, max: 4 },
    minutes: 75,
    maxEffort: true,
    balanced: true,
    workouts: [
      { key: 'up', emoji: '⚡', title: 'Upper Power', focus: 'Chest, back, shoulders, arms', minutes: 75, mobility: [ARMS], exercises: [
        ex('Barbell Bench Press', '4x3-5', 180, { step: 2.5 }),
        ex('Incline Dumbbell Bench Press', '3x6-10', 120, { step: 2 }),
        ex('Barbell Row', '4x3-5', 180, { step: 2.5 }),
        ex('Lat Pulldown', '3x6-10', 120, { step: 2.5 }),
        ex('Overhead Press', '3x5-8', 120, { step: 2.5 }),
        ex('Barbell Curl', '3x6-10', 75, { step: 2.5 }),
        ex('Skull Crusher', '3x6-10', 75, { step: 2.5 }),
      ] },
      { key: 'lp', emoji: '🦵', title: 'Lower Power', focus: 'Quads, hamstrings, glutes, calves', minutes: 75, mobility: [LEGS], exercises: [
        ex('Barbell Squat', '4x3-5', 180, { step: 5 }),
        ex('Deadlift', '3x3-5', 180, { step: 5 }),
        ex('Leg Press', '4x10-15', 120, { step: 10 }),
        ex('Lying Leg Curl', '3x6-10', 90, { step: 2.5 }),
        ex('Standing Calf Raise', '4x6-10', 60, { step: 5 }),
      ] },
      { key: 'uh', emoji: '💪', title: 'Upper Hypertrophy', focus: 'Chest, back, shoulders, arms', minutes: 75, mobility: [ARMS], exercises: [
        ex('Incline Bench Press', '3x8-12', 120, { step: 2.5 }),
        ex('Dumbbell Fly', '3x8-12', 75, { step: 2 }),
        ex('Seated Cable Row', '3x8-12', 90, { step: 2.5 }),
        ex('One-Arm Dumbbell Row', '3x8-12', 75, { step: 2 }),
        ex('Dumbbell Lateral Raise', '3x8-12', 60, { step: 1 }),
        ex('Incline Dumbbell Curl', '3x8-12', 60, { step: 1 }),
        ex('Triceps Pushdown', '3x8-12', 60, { step: 2.5 }),
      ] },
      { key: 'lh', emoji: '🔥', title: 'Lower Hypertrophy', focus: 'Quads, hamstrings, glutes, calves', minutes: 75, mobility: [LEGS], exercises: [
        ex('Front Squat', '3x8-12', 150, { step: 2.5 }),
        ex('Barbell Lunge', '3x8-12', 120, { step: 2.5 }),
        ex('Leg Extension', '3x10-15', 75, { step: 2.5 }),
        ex('Lying Leg Curl', '3x10-15', 75, { step: 2.5 }),
        ex('Seated Calf Raise', '3x8-12', 60, { step: 2.5 }),
      ] },
    ],
  },
  {
    id: 'gbr',
    name: 'Generic Bulking Routine',
    author: 'Lyle McDonald',
    source: 'https://bodyrecomposition.com/',
    summary: 'A classic 4-day upper/lower split: heavy 6–8s, then lighter 10–12s for each muscle twice a week.',
    provenance: 'A free, long-standing upper/lower template from a well-known sports nutrition and training author.',
    progression: 'Double progression: when every set reaches the top of the rep range, add weight next time.',
    kit: 'barbell',
    focus: ['muscle'],
    activity: ['1-2x', '3x+'],
    days: { ideal: 4, min: 4, max: 4 },
    minutes: 60,
    maxEffort: false,
    balanced: true,
    workouts: [
      { key: 'lower', emoji: '🦵', title: 'Lower', focus: 'Quads, hamstrings, glutes, calves, core', minutes: 60, mobility: [LEGS], exercises: [
        ex('Barbell Squat', '3x6-8', 180, { step: 5 }),
        ex('Romanian Deadlift', '3x6-8', 150, { step: 5 }),
        ex('Leg Press', '2x10-12', 120, { step: 10 }),
        ex('Lying Leg Curl', '2x10-12', 90, { step: 2.5 }),
        ex('Standing Calf Raise', '3x6-8', 75, { step: 5 }),
        ex('Cable Crunch', '2x8-12', 60, { step: 2.5 }),
      ] },
      { key: 'upper', emoji: '💪', title: 'Upper', focus: 'Chest, back, shoulders, arms', minutes: 60, mobility: [ARMS], exercises: [
        ex('Barbell Bench Press', '3x6-8', 180, { step: 2.5 }),
        ex('Barbell Row', '3x6-8', 150, { step: 2.5 }),
        ex('Dumbbell Shoulder Press', '2x10-12', 90, { step: 2 }),
        ex('Lat Pulldown', '2x10-12', 90, { step: 2.5 }),
        ex('Triceps Pushdown', '2x12-15', 60, { step: 2.5 }),
        ex('Dumbbell Bicep Curl', '2x12-15', 60, { step: 1 }),
      ] },
    ],
  },
  {
    id: 'ppl',
    name: 'Reddit PPL',
    author: 'u/metallicadpa',
    source: 'https://www.liftosaur.com/programs/metallicadpappl',
    summary: 'Push, pull, legs twice a week: a main lift with a top set, then 8–12 rep accessories.',
    provenance: 'The r/Fitness wiki’s recommended push/pull/legs program since 2015, for lifters who want 6 days a week.',
    progression: 'Main lifts: add 2.5kg each session you hit every rep (5kg on deadlift). Accessories: when every set reaches the top of the range, add weight. Miss reps 3 sessions running: take 10% off.',
    kit: 'barbell',
    focus: ['muscle'],
    activity: ['3x+'],
    days: { ideal: 6, min: 3, max: 6 },
    minutes: 70,
    maxEffort: true,
    balanced: true,
    workouts: [
      { key: 'pulla', emoji: '🏋️', title: 'Pull (Deadlift)', focus: 'Back, biceps, rear delts', minutes: 70, mobility: [LEGS], exercises: [
        ex('Deadlift', '1x5+', 180, { step: 5, note: AMRAP }),
        ex('Lat Pulldown', '3x8-12', 90, { step: 2.5 }),
        ex('Seated Cable Row', '3x8-12', 90, { step: 2.5 }),
        ex('Face Pull', '5x15-20', 60, { step: 2.5 }),
        ex('Hammer Curl', '4x8-12', 60, { step: 1 }),
        ex('Dumbbell Bicep Curl', '4x8-12', 60, { step: 1 }),
      ] },
      { key: 'pusha', emoji: '💪', title: 'Push (Bench)', focus: 'Chest, shoulders, triceps', minutes: 70, mobility: [ARMS], exercises: [
        ex('Barbell Bench Press', '4x5,1x5+', 180, { step: 2.5, note: AMRAP }),
        ex('Overhead Press', '3x8-12', 120, { step: 2.5 }),
        ex('Incline Dumbbell Bench Press', '3x8-12', 90, { step: 2 }),
        ex('Triceps Pushdown', '3x8-12', 60, { step: 2.5 }),
        ex('Overhead Triceps Extension', '3x8-12', 60, { step: 2.5 }),
        ex('Dumbbell Lateral Raise', '3x15-20', 60, { step: 1 }),
      ] },
      { key: 'legsa', emoji: '🦵', title: 'Legs', focus: 'Quads, hamstrings, glutes, calves', minutes: 70, mobility: [LEGS], exercises: [
        ex('Barbell Squat', '2x5,1x5+', 180, { step: 2.5, note: AMRAP }),
        ex('Romanian Deadlift', '3x8-12', 120, { step: 2.5 }),
        ex('Leg Press', '3x8-12', 120, { step: 5 }),
        ex('Lying Leg Curl', '3x8-12', 75, { step: 2.5 }),
        ex('Standing Calf Raise', '5x8-12', 60, { step: 2.5 }),
      ] },
      { key: 'pullb', emoji: '🚣', title: 'Pull (Row)', focus: 'Back, biceps, rear delts', minutes: 70, mobility: [ARMS], exercises: [
        ex('Barbell Row', '4x5,1x5+', 150, { step: 2.5, note: AMRAP }),
        ex('Lat Pulldown', '3x8-12', 90, { step: 2.5 }),
        ex('Seated Cable Row', '3x8-12', 90, { step: 2.5 }),
        ex('Face Pull', '5x15-20', 60, { step: 2.5 }),
        ex('Hammer Curl', '4x8-12', 60, { step: 1 }),
        ex('Dumbbell Bicep Curl', '4x8-12', 60, { step: 1 }),
      ] },
      { key: 'pushb', emoji: '🙌', title: 'Push (Press)', focus: 'Shoulders, chest, triceps', minutes: 70, mobility: [ARMS], exercises: [
        ex('Overhead Press', '4x5,1x5+', 150, { step: 2.5, note: AMRAP }),
        ex('Barbell Bench Press', '3x8-12', 120, { step: 2.5 }),
        ex('Incline Dumbbell Bench Press', '3x8-12', 90, { step: 2 }),
        ex('Triceps Pushdown', '3x8-12', 60, { step: 2.5 }),
        ex('Overhead Triceps Extension', '3x8-12', 60, { step: 2.5 }),
        ex('Dumbbell Lateral Raise', '3x15-20', 60, { step: 1 }),
      ] },
      { key: 'legsb', emoji: '🦵', title: 'Legs', focus: 'Quads, hamstrings, glutes, calves', minutes: 70, mobility: [LEGS], exercises: [
        ex('Barbell Squat', '2x5,1x5+', 180, { step: 2.5, note: AMRAP }),
        ex('Romanian Deadlift', '3x8-12', 120, { step: 2.5 }),
        ex('Leg Press', '3x8-12', 120, { step: 5 }),
        ex('Lying Leg Curl', '3x8-12', 75, { step: 2.5 }),
        ex('Standing Calf Raise', '5x8-12', 60, { step: 2.5 }),
      ] },
    ],
  },
  {
    id: 'dbstopgap',
    name: 'Dumbbell Stopgap',
    author: 'u/Cammorak (r/Fitness wiki)',
    source: 'https://thefitness.wiki/routines/dumbbell-stopgap/',
    summary: 'Two alternating full-body dumbbell workouts for training at home.',
    provenance: 'The r/Fitness wiki’s pick for dumbbell-only training. Needs dumbbells you can load up in small steps.',
    progression: 'Each set: as many reps as you can, up to 10. At 3 × 10, go up one dumbbell step. Stuck for 3 workouts: drop two steps and build back.',
    kit: 'dumbbells',
    focus: ['strength', 'muscle'],
    activity: ['sitting', 'light', '1-2x', '3x+'],
    days: { ideal: 3, min: 2, max: 4 },
    minutes: 35,
    maxEffort: false,
    balanced: true,
    workouts: [
      { key: 'a', emoji: '🦵', title: 'Workout A', focus: 'Legs, chest, hamstrings, core', minutes: 35, mobility: [{ name: 'Bodyweight Squat', prescription: '10', notes: 'Easy, full depth' }], exercises: [
        ex('Bulgarian Split Squat', '3x10', 60, { step: 2, note: 'As many as you can, up to 10 each leg. A lunge works too.' }),
        ex('Dumbbell Floor Press', '3x10', 60, { step: 2, note: 'As many as you can, up to 10.' }),
        ex('Stiff-Legged Dumbbell Deadlift', '3x10', 60, { step: 2, note: 'As many as you can, up to 10.' }),
        ex('Plank', '3x30s', 60, { note: 'Hold as long as you can with a straight body.' }),
      ] },
      { key: 'b', emoji: '🙌', title: 'Workout B', focus: 'Legs, shoulders, back, core', minutes: 35, mobility: [{ name: 'Bodyweight Squat', prescription: '10', notes: 'Easy, full depth' }], exercises: [
        ex('Bulgarian Split Squat', '3x10', 60, { step: 2, note: 'As many as you can, up to 10 each leg.' }),
        ex('Dumbbell Shoulder Press', '3x10', 60, { step: 2, note: 'Seated. As many as you can, up to 10.' }),
        ex('Bent Over Dumbbell Row', '3x10', 60, { step: 2, note: 'Both arms at once. As many as you can, up to 10.' }),
        ex('Plank', '3x30s', 60, { note: 'Hold as long as you can with a straight body.' }),
      ] },
    ],
  },
  {
    id: 'bwfrr',
    name: 'Bodyweight Recommended Routine',
    author: 'r/bodyweightfitness',
    source: 'https://redditbwf.github.io/wiki/recommended_routine.html',
    summary: 'Full-body bodyweight training in three pairs plus a core triplet, moving up progressions as you get stronger.',
    provenance: 'The r/bodyweightfitness community’s free routine, refined over a decade. Needs a pull-up bar (or rings) and something to dip on.',
    progression: 'Use the hardest version you can do 3 × 5–8. At 3 × 8 with good form, move to the next harder version and start again at 3 × 5.',
    kit: 'bodyweight',
    focus: ['strength', 'muscle'],
    activity: ['sitting', 'light', '1-2x', '3x+'],
    days: { ideal: 3, min: 2, max: 4 },
    minutes: 60,
    maxEffort: false,
    balanced: true,
    workouts: [
      { key: 'fb', emoji: '🤸', title: 'Full Body', focus: 'Full body: pull, legs, push, hinge, core', minutes: 60, mobility: [
        ARMS,
        { name: 'Bodyweight Squat', prescription: '10', notes: 'Reach up at the top' },
        { name: 'Wrist Circles', prescription: '10 each way' },
        { name: 'Dead Bug', prescription: '30s' },
      ], exercises: [
        ex('Pull-Up', '3x5-8', 90, { note: 'Pair with the next exercise: alternate sets. Too hard? Negative pull-ups or scapular pulls.' }),
        ex('Bulgarian Split Squat', '3x5-8', 90, { note: 'Easier: split squat. Harder: shrimp squat.' }),
        ex('Dips', '3x5-8', 90, { note: 'Pair with the next exercise. Too hard? Negative dips or a support hold.' }),
        ex('Single-Leg Romanian Deadlift', '3x5-8', 90, { note: 'Easier: both legs. Harder: Nordic curl.' }),
        ex('Inverted Row', '3x5-8', 90, { note: 'Pair with the next exercise. Easier: raise the bar or bend your knees.' }),
        ex('Push-Up', '3x5-8', 90, { note: 'Easier: incline push-up. Harder: diamond or decline.' }),
        ex('Plank', '3x30s', 60, { note: 'Core triplet: 60 s between exercises. Harder: ab rollout.' }),
        ex('Pallof Press', '3x8-12', 60, { note: 'With a band or cable, each side.' }),
        ex('Reverse Hyperextension', '3x8-12', 60, { note: 'Off a bed or bench edge.' }),
      ] },
    ],
  },
  {
    id: 'growingstronger',
    name: 'Growing Stronger',
    author: 'CDC & Tufts University',
    source: 'https://stacks.cdc.gov/view/cdc/11447',
    summary: 'A gentle 12-week home program for older adults: bodyweight first, then light dumbbells and ankle weights.',
    provenance: 'Developed at Tufts University with the CDC and tested in studies of older adults. Public domain.',
    progression: 'Two sets of 10, slowly (2 up, pause, 4 down). When 10 reps feel easy, do the second set a little heavier; when you could do all 20 in one go, go heavier on both.',
    kit: 'bodyweight',
    focus: ['health'],
    activity: ['sitting', 'light'],
    days: { ideal: 3, min: 2, max: 3 },
    minutes: 40,
    maxEffort: false,
    balanced: true,
    olderAdults: true,
    phases: [2, 4],
    workouts: [
      { key: 'p1', emoji: '🌱', title: 'Getting Started', focus: 'Legs, chest, calves', minutes: 30, mobility: [{ name: 'Walking', prescription: '5 min', notes: 'Easy pace' }, ARMS], exercises: [
        ex('Bodyweight Squat', '2x10', 90, { note: 'Sit back to a sturdy chair and stand up; use your hands at first if you need to.' }),
        ex('Wall Push-Up', '2x10', 90),
        ex('Standing Calf Raise', '2x10', 90, { note: 'Toe stands: hold a chair for balance.' }),
      ] },
      { key: 'p2', emoji: '🪜', title: 'Stepping Up', focus: 'Full body with light weights', minutes: 40, mobility: [{ name: 'Walking', prescription: '5 min', notes: 'Easy pace' }, ARMS], exercises: [
        ex('Bodyweight Squat', '2x10', 90, { note: 'To a sturdy chair.' }),
        ex('Wall Push-Up', '2x10', 90),
        ex('Standing Calf Raise', '2x10', 90, { note: 'Toe stands: hold a chair for balance.' }),
        ex('Dumbbell Bicep Curl', '2x10', 90, { step: 0.5, note: 'Start with 1–1.5kg.' }),
        ex('Step-Up', '2x10', 90, { note: 'On a stair, each leg. Hold the rail.' }),
        ex('Dumbbell Shoulder Press', '2x10', 90, { step: 0.5, note: 'Start with 1–1.5kg.' }),
        ex('Side Hip Raise', '2x10', 90, { note: 'Each leg, holding a chair. Ankle weights later.' }),
      ] },
      { key: 'p3', emoji: '🌳', title: 'Complementing', focus: 'Full body, knees, core and back', minutes: 50, mobility: [{ name: 'Walking', prescription: '5 min', notes: 'Easy pace' }, ARMS], exercises: [
        ex('Bodyweight Squat', '2x10', 90, { note: 'To a sturdy chair.' }),
        ex('Dumbbell Bicep Curl', '2x10', 90, { step: 0.5 }),
        ex('Step-Up', '2x10', 90, { note: 'On a stair, each leg.' }),
        ex('Dumbbell Shoulder Press', '2x10', 90, { step: 0.5 }),
        ex('Leg Extension', '2x10', 90, { note: 'Seated, with ankle weights, each leg.' }),
        ex('Standing Leg Curl', '2x10', 90, { note: 'Holding a chair, with ankle weights, each leg.' }),
        ex('Superman', '2x10', 90, { note: 'Floor back extension: lift one arm and the opposite leg.' }),
      ] },
    ],
  },
  {
    id: 'bondsplit',
    name: 'Bond Split',
    author: 'Custom split',
    summary: 'Upper, lower, upper: heavy compound lifts first, then supersets for shoulders and arms.',
    provenance: 'A custom split rather than a published program: two upper days and a lower day, each opening with a heavy compound lift.',
    progression: 'Double progression: once every set of a lift reaches the top of its rep range, add the smallest jump next session (2kg per dumbbell, 2.5kg on a barbell or cable stack).',
    kit: 'barbell',
    focus: ['muscle', 'strength'],
    activity: ['1-2x', '3x+'],
    days: { ideal: 3, min: 3, max: 3 },
    minutes: 65,
    maxEffort: false,
    balanced: true,
    custom: true,
    workouts: [
      { key: 'uppera', emoji: '💪', title: 'Upper A', focus: 'Chest, back, shoulders, arms', minutes: 60, mobility: [OPEN_BOOK, PULL_APART], exercises: [
        ex('Dumbbell Bench Press', '3x6-8', 120, { step: 2, rpe: 8, note: 'Flat bench, weight is per dumbbell. Shoulder blades pinned back, 2s lowering.' }),
        ex('Lat Pulldown', '4x8-10', 90, { step: 2.5, rpe: 8, note: 'Pull to the upper chest, full stretch at the top.' }),
        ex('Cable Fly', '3x12', 60, { step: 2.5, rpe: 8, note: 'Weight is per side. Soft elbows, deep stretch, squeeze at the middle.' }),
        ...LATERALS,
        ...ARMS_SUPERSET,
      ] },
      { key: 'lower', emoji: '🦵', title: 'Lower', focus: 'Quads, hamstrings, glutes, calves', minutes: 60, mobility: [
        { name: "World's Greatest Stretch", prescription: '5 each side' },
        { name: 'Glute Bridge', prescription: '2 × 10' },
      ], exercises: [
        ex('Barbell Squat', '3x2-4', 180, { step: 2.5, rpe: 7, note: 'Heavy and low reps, with a rep or two left in the tank. Brace hard, controlled descent.' }),
        ex('Romanian Deadlift', '3x2-4', 180, { step: 2.5, rpe: 7, note: 'Barbell. Hips back, bar close, stop when the hamstrings are stretched.' }),
        ex('Kettlebell Split Squat', '3x4-6 each leg', 120, { step: 4, rpe: 8, note: 'Goblet hold. Back knee to just above the floor.' }),
        ex('Kettlebell Single-Leg Romanian Deadlift', '3x4-6 each leg', 90, { step: 4, rpe: 8, note: 'Kettlebell in the opposite hand, hips square.' }),
        ex('Single-Leg Glute Bridge Hold', '2x20s', 45, { note: 'Each set is 20s on each side. Hips level, squeeze hard.' }),
        ex('Calf Raise Isohold', '3x20s', 45, { note: 'Hold at the top of a calf raise, heels as high as they go.' }),
      ] },
      { key: 'upperb', emoji: '🦾', title: 'Upper B', focus: 'Chest, back, shoulders, rear delts, arms', minutes: 70, mobility: [
        PULL_APART,
        { name: 'Scapular Pull-Up', prescription: '8', notes: 'Primes the lats for pull-ups' },
      ], exercises: [
        ex('Barbell Bench Press', '3x4-6', 180, { step: 2.5, rpe: 8, note: 'Feet planted, slight arch, bar to the lower chest.' }),
        ex('Incline Dumbbell Press', '3x6-8', 120, { step: 2, rpe: 8, note: 'Weight is per dumbbell, 30–45° bench.' }),
        ex('Pull-Up', '3xAMRAP', 120, { rpe: 8, note: 'Bodyweight. Stop each set 1–2 reps short of failure.' }),
        ex('Cable Fly', '3x12', 60, { step: 2.5, rpe: 8, note: 'Weight is per side. Soft elbows, deep stretch.' }),
        ...LATERALS,
        ex('Rear Delt Fly', '2x15', 60, { step: 1, rpe: 8, note: 'Weight is per dumbbell. Lead with the elbows, no swinging.' }),
        ...ARMS_SUPERSET,
      ] },
    ],
  },
]

export function programById(id: string): ProgramTemplate | undefined {
  return PROGRAM_LIBRARY.find((p) => p.id === id)
}
