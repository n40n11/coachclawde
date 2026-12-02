import { LOAD_GRIDS, type LoadGridSpec } from './coachingConfig'
import { KG_PER_LB, type WeightUnit } from './units'

export type LoadSemantics =
  | 'total_external' | 'per_hand' | 'per_side' | 'machine_stack'
  | 'bodyweight' | 'added_weight' | 'assistance' | 'other'

export interface ExerciseMetadata {
  exerciseId: string
  movementFamily: string
  equipmentType: string
  loadSemantics: LoadSemantics
  requiresEquipmentKey: boolean
  availableLoadsKg?: number[]
  minLoadKg?: number
  incrementKg?: number
  autoLoadSupported: boolean
}

interface Rule {
  test: RegExp
  equipmentType: string
  loadSemantics: LoadSemantics
  autoLoadSupported: boolean
  requiresEquipmentKey?: boolean
}

const RULES: Rule[] = [
  { test: /\b(plank|hold|hang|wall sit|carry|walk|stretch)\b/, equipmentType: 'none', loadSemantics: 'other', autoLoadSupported: false },
  { test: /\bassist(ed)?\b/, equipmentType: 'machine', loadSemantics: 'assistance', autoLoadSupported: false },
  { test: /\bweighted\b/, equipmentType: 'belt', loadSemantics: 'added_weight', autoLoadSupported: false },
  { test: /\bband(s|ed)?\b/, equipmentType: 'band', loadSemantics: 'other', autoLoadSupported: false },
  { test: /\bsmith\b/, equipmentType: 'smith', loadSemantics: 'other', autoLoadSupported: false },
  { test: /\b(goblet)\b/, equipmentType: 'dumbbell', loadSemantics: 'total_external', autoLoadSupported: true },
  { test: /\bdouble kettlebell\b/, equipmentType: 'kettlebell', loadSemantics: 'per_hand', autoLoadSupported: true },
  { test: /\bkettlebell\b/, equipmentType: 'kettlebell', loadSemantics: 'total_external', autoLoadSupported: true },
  { test: /\bdumbbells?\b/, equipmentType: 'dumbbell', loadSemantics: 'per_hand', autoLoadSupported: true },
  { test: /\bcable\b/, equipmentType: 'cable', loadSemantics: 'machine_stack', autoLoadSupported: true, requiresEquipmentKey: true },
  { test: /\b(machine|pulldown|pull-down|leg press|leg extension|leg curl|pec deck|hack squat)\b/, equipmentType: 'machine', loadSemantics: 'machine_stack', autoLoadSupported: true, requiresEquipmentKey: true },
  { test: /\bez[- ]?bar\b/, equipmentType: 'ez-bar', loadSemantics: 'total_external', autoLoadSupported: true },
  { test: /\b(trap|hex)[- ]?bar\b/, equipmentType: 'trap-bar', loadSemantics: 'total_external', autoLoadSupported: true },
  { test: /\bbarbell\b/, equipmentType: 'barbell', loadSemantics: 'total_external', autoLoadSupported: true },
  { test: /\b(push-?ups?|press-?ups?|pull-?ups?|chin-?ups?|dips?|inverted row|burpees?|sit-?ups?|crunch(es)?|lunges?|glute bridge|air squat|jump squat|bodyweight)\b/, equipmentType: 'none', loadSemantics: 'bodyweight', autoLoadSupported: false },
  { test: /\b(squat|bench press|deadlift|overhead press|military press|push press|hip thrust|good morning|pendlay row|bent[- ]over row|power clean)\b/, equipmentType: 'barbell', loadSemantics: 'total_external', autoLoadSupported: true },
]

const FAMILIES: [RegExp, string][] = [
  [/squat|leg press|lunge/, 'squat'],
  [/deadlift|hip thrust|good morning|bridge|swing/, 'hinge'],
  [/bench|chest|push|dip|fly|pec/, 'horizontal-push'],
  [/overhead|shoulder|military|lateral raise/, 'vertical-push'],
  [/pulldown|pull-down|pull-?up|chin/, 'vertical-pull'],
  [/row/, 'horizontal-pull'],
  [/curl|extension|pushdown|raise/, 'isolation'],
]

export function exerciseKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ')
}

export function toKg(value: number, unit: WeightUnit): number {
  return unit === 'lb' ? value * KG_PER_LB : value
}

function gridLoads(spec: LoadGridSpec, unit: WeightUnit): number[] {
  if ('listKg' in spec) return [...spec.listKg]
  const out: number[] = []
  for (let i = 0; spec.min + i * spec.step <= spec.max + 1e-9; i++) out.push(toKg(spec.min + i * spec.step, unit))
  return out
}

export function exerciseMetadata(name: string, unit: WeightUnit = 'kg'): ExerciseMetadata {
  const key = exerciseKey(name)
  const rule = RULES.find((r) => r.test.test(key))
  const movementFamily = FAMILIES.find(([re]) => re.test(key))?.[1] ?? 'other'
  if (!rule) {
    return { exerciseId: key, movementFamily, equipmentType: 'unknown', loadSemantics: 'other', requiresEquipmentKey: false, autoLoadSupported: false }
  }
  const grid = LOAD_GRIDS[rule.equipmentType]
  const loads = grid && rule.autoLoadSupported ? gridLoads(grid[unit], unit) : undefined
  return {
    exerciseId: key,
    movementFamily,
    equipmentType: rule.equipmentType,
    loadSemantics: rule.loadSemantics,
    requiresEquipmentKey: !!rule.requiresEquipmentKey,
    ...(loads ? { availableLoadsKg: loads, minLoadKg: loads[0] } : {}),
    ...(grid && 'step' in grid[unit] ? { incrementKg: toKg(grid[unit].step, unit) } : {}),
    autoLoadSupported: rule.autoLoadSupported,
  }
}

export function loadAtOrBelow(meta: ExerciseMetadata, kg: number): number | null {
  const loads = meta.availableLoadsKg ?? []
  let best: number | null = null
  for (const l of loads) if (l <= kg + 1e-9 && (best == null || l > best)) best = l
  return best
}

export function loadBelow(meta: ExerciseMetadata, kg: number): number | null {
  return loadAtOrBelow(meta, kg - 1e-6)
}
