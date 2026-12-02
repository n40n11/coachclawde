import type { MuscleId } from './muscleRegistry'

export const EXERCISE_MUSCLE_MAP_VERSION = 1

export interface ExerciseMuscles {
  key: string
  names: string[]
  muscles: Partial<Record<MuscleId, number>>
  bodyweight?: number
  strength?: false
}

const BENCH: ExerciseMuscles['muscles'] = { pectoralis_lower: 1, pectoralis_upper: 0.6, triceps: 0.6, deltoid_anterior: 0.5 }
const INCLINE: ExerciseMuscles['muscles'] = { pectoralis_upper: 1, pectoralis_lower: 0.5, deltoid_anterior: 0.6, triceps: 0.5 }
const PRESS: ExerciseMuscles['muscles'] = { deltoid_anterior: 1, deltoid_lateral: 0.5, triceps: 0.6, pectoralis_upper: 0.3, trapezius_upper: 0.3 }
const FLY: ExerciseMuscles['muscles'] = { pectoralis_lower: 1, pectoralis_upper: 0.6, deltoid_anterior: 0.3 }
const LATERAL: ExerciseMuscles['muscles'] = { deltoid_lateral: 1, trapezius_upper: 0.3 }
const REAR_DELT: ExerciseMuscles['muscles'] = { deltoid_posterior: 1, rhomboids: 0.5, trapezius_middle: 0.5 }
const ROW: ExerciseMuscles['muscles'] = { latissimus_dorsi: 0.8, trapezius_middle: 0.8, rhomboids: 0.8, deltoid_posterior: 0.5, biceps: 0.5, erector_spinae: 0.4, forearm_flexors: 0.2 }
const ONE_ARM_ROW: ExerciseMuscles['muscles'] = { latissimus_dorsi: 1, rhomboids: 0.7, trapezius_middle: 0.6, deltoid_posterior: 0.4, biceps: 0.5 }
const CABLE_ROW: ExerciseMuscles['muscles'] = { latissimus_dorsi: 0.8, trapezius_middle: 0.8, rhomboids: 0.8, deltoid_posterior: 0.4, biceps: 0.5 }
const PULLDOWN: ExerciseMuscles['muscles'] = { latissimus_dorsi: 1, biceps: 0.5, trapezius_middle: 0.3, rhomboids: 0.3, brachialis: 0.3, deltoid_posterior: 0.2 }
const PULL_UP: ExerciseMuscles['muscles'] = { latissimus_dorsi: 1, biceps: 0.6, trapezius_middle: 0.4, rhomboids: 0.4, brachialis: 0.4, forearm_flexors: 0.3 }
const CHIN_UP: ExerciseMuscles['muscles'] = { latissimus_dorsi: 1, biceps: 0.8, brachialis: 0.5, trapezius_middle: 0.3, rhomboids: 0.3, forearm_flexors: 0.3 }
const CURL: ExerciseMuscles['muscles'] = { biceps: 1, brachialis: 0.5, forearm_flexors: 0.3 }
const TRICEPS: ExerciseMuscles['muscles'] = { triceps: 1 }
const SQUAT: ExerciseMuscles['muscles'] = { quadriceps: 1, gluteus_maximus: 0.8, adductors: 0.4, erector_spinae: 0.3 }
const LUNGE: ExerciseMuscles['muscles'] = { quadriceps: 1, gluteus_maximus: 0.8, adductors: 0.4, gluteus_medius: 0.3, hamstrings: 0.2 }
const RDL: ExerciseMuscles['muscles'] = { hamstrings: 1, gluteus_maximus: 0.8, erector_spinae: 0.5, adductors: 0.3, forearm_flexors: 0.3 }
const SINGLE_LEG_RDL: ExerciseMuscles['muscles'] = { hamstrings: 1, gluteus_maximus: 0.9, gluteus_medius: 0.5, erector_spinae: 0.3 }
const LEG_CURL: ExerciseMuscles['muscles'] = { hamstrings: 1, gastrocnemius: 0.3 }
const CALF: ExerciseMuscles['muscles'] = { gastrocnemius: 1, soleus: 0.6 }
const CRUNCH: ExerciseMuscles['muscles'] = { rectus_abdominis: 1, obliques: 0.3 }

export const EXERCISE_MUSCLES: ExerciseMuscles[] = [
  { key: 'bench-press', names: ['Barbell Bench Press', 'Bench Press', 'Flat Bench Press', 'Dumbbell Bench Press', 'Machine Chest Press', 'Chest Press', 'Smith Machine Bench Press'], muscles: BENCH },
  { key: 'floor-press', names: ['Dumbbell Floor Press', 'Floor Press'], muscles: { pectoralis_lower: 1, triceps: 0.7, pectoralis_upper: 0.5, deltoid_anterior: 0.4 } },
  { key: 'incline-press', names: ['Incline Bench Press', 'Incline Dumbbell Bench Press', 'Incline Dumbbell Press', 'Incline Barbell Bench Press'], muscles: INCLINE },
  { key: 'decline-press', names: ['Decline Bench Press', 'Decline Dumbbell Bench Press'], muscles: { pectoralis_lower: 1, pectoralis_upper: 0.3, triceps: 0.6, deltoid_anterior: 0.3 } },
  { key: 'close-grip-bench', names: ['Close-Grip Bench Press', 'Close Grip Bench Press'], muscles: { triceps: 1, pectoralis_lower: 0.6, deltoid_anterior: 0.4, pectoralis_upper: 0.3 } },
  { key: 'push-up', names: ['Push-Up', 'Push Up', 'Pushup', 'Press-Up', 'Press Up'], muscles: { ...BENCH, serratus_anterior: 0.3, rectus_abdominis: 0.2 }, bodyweight: 0.64 },
  { key: 'wall-push-up', names: ['Wall Push-Up', 'Incline Push-Up', 'Knee Push-Up'], muscles: { ...BENCH, serratus_anterior: 0.3 }, strength: false },
  { key: 'dips', names: ['Dips', 'Dip', 'Chest Dip', 'Tricep Dip', 'Bench Dip'], muscles: { triceps: 1, pectoralis_lower: 0.8, deltoid_anterior: 0.5 }, bodyweight: 1 },
  { key: 'fly', names: ['Dumbbell Fly', 'Cable Fly', 'Pec Deck', 'Chest Fly', 'Cable Crossover'], muscles: FLY },
  { key: 'overhead-press', names: ['Overhead Press', 'Barbell Overhead Press', 'Military Press', 'Dumbbell Shoulder Press', 'Seated Dumbbell Press', 'Shoulder Press', 'Arnold Press', 'Machine Shoulder Press', 'Push Press'], muscles: PRESS },
  { key: 'lateral-raise', names: ['Dumbbell Lateral Raise', 'Lateral Raise', 'Seated Lateral Raise', 'Standing Lateral Raise', 'Cable Lateral Raise', 'Side Lateral Raise'], muscles: LATERAL },
  { key: 'front-raise', names: ['Front Raise', 'Dumbbell Front Raise', 'Plate Front Raise'], muscles: { deltoid_anterior: 1, pectoralis_upper: 0.3 } },
  { key: 'rear-delt-fly', names: ['Rear Delt Fly', 'Reverse Fly', 'Reverse Pec Deck', 'Bent Over Reverse Fly'], muscles: REAR_DELT },
  { key: 'face-pull', names: ['Face Pull'], muscles: { deltoid_posterior: 1, trapezius_middle: 0.6, rhomboids: 0.5, trapezius_lower: 0.3 } },
  { key: 'band-pull-apart', names: ['Band Pull-Apart'], muscles: { deltoid_posterior: 0.8, rhomboids: 0.6, trapezius_middle: 0.6 }, strength: false },
  { key: 'shrug', names: ['Shrug', 'Barbell Shrug', 'Dumbbell Shrug'], muscles: { trapezius_upper: 1, forearm_flexors: 0.3 } },
  { key: 'upright-row', names: ['Upright Row'], muscles: { deltoid_lateral: 0.8, trapezius_upper: 0.8, biceps: 0.3 } },
  { key: 'pull-up', names: ['Pull-Up', 'Pull Up', 'Pullup', 'Weighted Pull-Up'], muscles: PULL_UP, bodyweight: 1 },
  { key: 'chin-up', names: ['Chin-Up', 'Chin Up', 'Chinup', 'Weighted Chin-Up'], muscles: CHIN_UP, bodyweight: 1 },
  { key: 'scapular-pull-up', names: ['Scapular Pull-Up'], muscles: { trapezius_lower: 0.8, rhomboids: 0.5, latissimus_dorsi: 0.4 }, strength: false },
  { key: 'lat-pulldown', names: ['Lat Pulldown', 'Wide-Grip Lat Pulldown', 'Close-Grip Lat Pulldown'], muscles: PULLDOWN },
  { key: 'barbell-row', names: ['Barbell Row', 'Bent Over Row', 'Bent Over Barbell Row', 'Pendlay Row', 'T-Bar Row'], muscles: ROW },
  { key: 'dumbbell-row', names: ['One-Arm Dumbbell Row', 'Dumbbell Row', 'Bent Over Dumbbell Row', 'Single-Arm Dumbbell Row', 'Chest-Supported Dumbbell Row'], muscles: ONE_ARM_ROW },
  { key: 'cable-row', names: ['Seated Cable Row', 'Cable Row', 'Machine Row', 'Seated Row'], muscles: CABLE_ROW },
  { key: 'inverted-row', names: ['Inverted Row', 'Bodyweight Row'], muscles: ROW, bodyweight: 0.6 },
  { key: 'deadlift', names: ['Deadlift', 'Conventional Deadlift', 'Barbell Deadlift', 'Trap Bar Deadlift', 'Sumo Deadlift'], muscles: { erector_spinae: 1, gluteus_maximus: 0.9, hamstrings: 0.7, quadriceps: 0.5, forearm_flexors: 0.5, trapezius_upper: 0.4, adductors: 0.4, latissimus_dorsi: 0.3 } },
  { key: 'romanian-deadlift', names: ['Romanian Deadlift', 'Stiff-Legged Deadlift', 'Stiff-Legged Dumbbell Deadlift', 'Dumbbell Romanian Deadlift'], muscles: RDL },
  { key: 'single-leg-rdl', names: ['Single-Leg Romanian Deadlift', 'Kettlebell Single-Leg Romanian Deadlift'], muscles: SINGLE_LEG_RDL },
  { key: 'good-morning', names: ['Good Morning'], muscles: { hamstrings: 1, erector_spinae: 0.8, gluteus_maximus: 0.7 } },
  { key: 'back-extension', names: ['Back Extension', 'Hyperextension', '45-Degree Back Extension'], muscles: { erector_spinae: 0.9, gluteus_maximus: 0.8, hamstrings: 0.6 }, strength: false },
  { key: 'reverse-hyper', names: ['Reverse Hyperextension'], muscles: { gluteus_maximus: 1, hamstrings: 0.6, erector_spinae: 0.6 }, strength: false },
  { key: 'superman', names: ['Superman'], muscles: { erector_spinae: 1, gluteus_maximus: 0.4 }, strength: false },
  { key: 'curl', names: ['Barbell Curl', 'Dumbbell Bicep Curl', 'Cable Bicep Curl', 'Incline Dumbbell Curl', 'EZ-Bar Curl', 'Preacher Curl', 'Bicep Curl', 'Concentration Curl'], muscles: CURL },
  { key: 'hammer-curl', names: ['Hammer Curl', 'Cross-Body Hammer Curl'], muscles: { brachialis: 1, biceps: 0.6, forearm_extensors: 0.6 } },
  { key: 'reverse-curl', names: ['Reverse Curl', 'Reverse Barbell Curl'], muscles: { forearm_extensors: 1, brachialis: 0.8, biceps: 0.4 } },
  { key: 'triceps-pushdown', names: ['Tricep Pushdown', 'Triceps Pushdown', 'Rope Pushdown', 'Cable Pushdown'], muscles: TRICEPS },
  { key: 'triceps-extension', names: ['Overhead Triceps Extension', 'Skull Crusher', 'Lying Triceps Extension', 'Tricep Kickback', 'Dumbbell Overhead Tricep Extension'], muscles: TRICEPS },
  { key: 'wrist-curl', names: ['Wrist Curl'], muscles: { forearm_flexors: 1 } },
  { key: 'reverse-wrist-curl', names: ['Reverse Wrist Curl'], muscles: { forearm_extensors: 1 } },
  { key: 'farmers-carry', names: ["Farmer's Walk", "Farmer's Carry", 'Farmers Walk', 'Farmers Carry', 'Suitcase Carry'], muscles: { forearm_flexors: 1, trapezius_upper: 0.8, obliques: 0.3, quadriceps: 0.2 }, strength: false },
  { key: 'back-squat', names: ['Barbell Squat', 'Back Squat', 'Squat', 'Smith Machine Squat', 'Box Squat'], muscles: SQUAT },
  { key: 'front-squat', names: ['Front Squat'], muscles: { quadriceps: 1, gluteus_maximus: 0.6, erector_spinae: 0.4, adductors: 0.3, rectus_abdominis: 0.2 } },
  { key: 'goblet-squat', names: ['Goblet Squat', 'Dumbbell Squat', 'Kettlebell Goblet Squat'], muscles: { quadriceps: 1, gluteus_maximus: 0.7, adductors: 0.4, rectus_abdominis: 0.2 } },
  { key: 'bodyweight-squat', names: ['Bodyweight Squat', 'Air Squat'], muscles: { quadriceps: 1, gluteus_maximus: 0.7, adductors: 0.3 }, bodyweight: 0.7 },
  { key: 'leg-press', names: ['Leg Press'], muscles: { quadriceps: 1, gluteus_maximus: 0.6, adductors: 0.3 } },
  { key: 'hack-squat', names: ['Hack Squat'], muscles: { quadriceps: 1, gluteus_maximus: 0.5 } },
  { key: 'leg-extension', names: ['Leg Extension'], muscles: { quadriceps: 1 } },
  { key: 'lunge', names: ['Barbell Lunge', 'Lunge', 'Dumbbell Lunge', 'Walking Lunge', 'Reverse Lunge'], muscles: LUNGE },
  { key: 'split-squat', names: ['Bulgarian Split Squat', 'Split Squat', 'Kettlebell Split Squat', 'Dumbbell Split Squat'], muscles: LUNGE },
  { key: 'step-up', names: ['Step-Up', 'Step Up', 'Dumbbell Step-Up'], muscles: { quadriceps: 1, gluteus_maximus: 0.8, gluteus_medius: 0.3 } },
  { key: 'leg-curl', names: ['Lying Leg Curl', 'Seated Leg Curl', 'Standing Leg Curl', 'Leg Curl', 'Nordic Curl'], muscles: LEG_CURL },
  { key: 'hip-thrust', names: ['Hip Thrust', 'Barbell Hip Thrust'], muscles: { gluteus_maximus: 1, hamstrings: 0.4, gluteus_medius: 0.3, quadriceps: 0.2 } },
  { key: 'glute-bridge', names: ['Glute Bridge', 'Single-Leg Glute Bridge', 'Single-Leg Glute Bridge Hold', 'Barbell Glute Bridge'], muscles: { gluteus_maximus: 1, hamstrings: 0.5 }, strength: false },
  { key: 'hip-abduction', names: ['Hip Abduction', 'Clamshell', 'Cable Hip Abduction'], muscles: { gluteus_medius: 1 } },
  { key: 'hip-adduction', names: ['Hip Adduction', 'Copenhagen Plank', 'Cable Hip Adduction'], muscles: { adductors: 1 } },
  { key: 'calf-raise', names: ['Standing Calf Raise', 'Calf Raise', 'Calf Raise Isohold', 'Single-Leg Calf Raise'], muscles: CALF },
  { key: 'seated-calf-raise', names: ['Seated Calf Raise'], muscles: { soleus: 1, gastrocnemius: 0.5 } },
  { key: 'tibialis-raise', names: ['Tibialis Raise'], muscles: { tibialis_anterior: 1 }, strength: false },
  { key: 'plank', names: ['Plank', 'Front Plank'], muscles: { rectus_abdominis: 1, obliques: 0.6, serratus_anterior: 0.2 }, strength: false },
  { key: 'side-plank', names: ['Side Plank', 'Side Hip Raise'], muscles: { obliques: 1, gluteus_medius: 0.5 }, strength: false },
  { key: 'dead-bug', names: ['Dead Bug'], muscles: { rectus_abdominis: 1, obliques: 0.4, hip_flexors: 0.4 }, strength: false },
  { key: 'leg-raise', names: ['Hanging Leg Raise', 'Leg Raise', 'Lying Leg Raise', 'Hanging Knee Raise', "Captain's Chair Leg Raise"], muscles: { hip_flexors: 1, rectus_abdominis: 0.8, obliques: 0.4 }, strength: false },
  { key: 'ab-wheel', names: ['Ab Roller', 'Ab Wheel Rollout', 'Ab Rollout'], muscles: { rectus_abdominis: 1, obliques: 0.5, latissimus_dorsi: 0.3, serratus_anterior: 0.3 }, strength: false },
  { key: 'crunch', names: ['Cable Crunch', 'Crunch', 'Decline Crunch'], muscles: CRUNCH },
  { key: 'sit-up', names: ['Sit-Up', 'Sit Up'], muscles: { rectus_abdominis: 1, hip_flexors: 0.5, obliques: 0.3 }, strength: false },
  { key: 'pallof-press', names: ['Pallof Press'], muscles: { obliques: 1, rectus_abdominis: 0.5 }, strength: false },
  { key: 'russian-twist', names: ['Russian Twist'], muscles: { obliques: 1, hip_flexors: 0.3 }, strength: false },
]

const PLURALS: Record<string, string> = {
  triceps: 'tricep', biceps: 'bicep', calves: 'calf', flies: 'fly', glutes: 'glute', abs: 'ab',
  dips: 'dip', presses: 'press', raises: 'raise', curls: 'curl', rows: 'row', squats: 'squat',
  lunges: 'lunge', pushdowns: 'pushdown', extensions: 'extension', crunches: 'crunch',
  pullups: 'pullup', pushups: 'pushup', chinups: 'chinup', shrugs: 'shrug', thrusts: 'thrust',
  db: 'dumbbell', bb: 'barbell', kb: 'kettlebell', farmers: 'farmer',
}

const EQUIPMENT = new Set(['barbell', 'dumbbell', 'kettlebell', 'cable', 'machine', 'smith', 'ez', 'bar', 'weighted', 'band'])

function tokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/'s\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((t) => PLURALS[t] ?? singular(t))
}

function singular(t: string): string {
  return t.length >= 3 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t
}

export function exerciseKey(name: string): string {
  return tokens(name).join('')
}

function looseKey(name: string): string {
  return tokens(name).filter((t) => !EQUIPMENT.has(t)).join('')
}

const EXACT = new Map<string, ExerciseMuscles>()
const LOOSE = new Map<string, ExerciseMuscles | null>()
for (const entry of EXERCISE_MUSCLES) {
  for (const n of entry.names) {
    EXACT.set(exerciseKey(n), entry)
    const loose = looseKey(n)
    const seen = LOOSE.get(loose)
    LOOSE.set(loose, seen === undefined || seen === entry ? entry : null)
  }
}

export function musclesForExercise(name: string): ExerciseMuscles | undefined {
  const exact = EXACT.get(exerciseKey(name))
  if (exact) return exact
  const loose = looseKey(name)
  return loose ? LOOSE.get(loose) ?? undefined : undefined
}

export function unmappedExercises(names: Iterable<string>): string[] {
  const out = new Map<string, string>()
  for (const n of names) {
    if (!n.trim() || musclesForExercise(n)) continue
    if (!out.has(exerciseKey(n))) out.set(exerciseKey(n), n.trim())
  }
  return [...out.values()].sort((a, b) => a.localeCompare(b))
}
