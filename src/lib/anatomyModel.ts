import type { AnatomyModel } from '../types'
import type { MuscleId } from './muscleRegistry'

export type Vec3 = [number, number, number]
export type Side = 'left' | 'right'

export interface Ellipsoid {
  center: Vec3
  radii: Vec3
  axis: Vec3
}

export interface MusclePart extends Ellipsoid {
  id: string
  muscle: MuscleId
  side: Side
}

export type BodyPart =
  | { shape: 'ellipsoid'; part: Ellipsoid }
  | { shape: 'capsule'; from: Vec3; to: Vec3; radius: number }

export interface AnatomyFigure {
  variant: AnatomyModel
  developmentAsset: true
  height: number
  focusY: number
  muscles: MusclePart[]
  body: BodyPart[]
}

interface Proportions {
  shoulderX: number
  hipX: number
  ribX: number
  waistX: number
  upper: number
  lower: number
  scale: number
}

const PROPORTIONS: Record<AnatomyModel, Proportions> = {
  male: { shoulderX: 0.19, hipX: 0.09, ribX: 0.15, waistX: 0.12, upper: 1, lower: 1, scale: 1 },
  female: { shoulderX: 0.168, hipX: 0.102, ribX: 0.13, waistX: 0.105, upper: 0.86, lower: 0.97, scale: 0.94 },
}

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s]
const mirror = (a: Vec3): Vec3 => [-a[0], a[1], a[2]]

export function anatomyFigure(variant: AnatomyModel): AnatomyFigure {
  const p = PROPORTIONS[variant]
  const S: Vec3 = [p.shoulderX, 1.42, -0.01]
  const E: Vec3 = [p.shoulderX + 0.06, 1.14, -0.02]
  const W: Vec3 = [p.shoulderX + 0.1, 0.89, 0.02]
  const H: Vec3 = [p.shoulderX + 0.115, 0.78, 0.03]
  const P: Vec3 = [p.hipX, 0.92, 0]
  const K: Vec3 = [p.hipX + 0.005, 0.5, 0.01]
  const A: Vec3 = [p.hipX + 0.01, 0.08, -0.01]
  const T: Vec3 = [p.hipX + 0.02, 0.025, 0.12]
  const u = p.upper
  const l = p.lower

  const left: Omit<MusclePart, 'id' | 'side'>[] = [
    { muscle: 'pectoralis_upper', center: [0.075, 1.37, 0.088], radii: [0.03 * u, 0.072 * u, 0.03 * u], axis: [1, 0.25, 0.1] },
    { muscle: 'pectoralis_lower', center: [0.075, 1.3, 0.093], radii: [0.048 * u, 0.078 * u, 0.04 * u], axis: [1, 0.08, 0.15] },
    { muscle: 'serratus_anterior', center: [p.ribX - 0.02, 1.21, 0.055], radii: [0.024, 0.06, 0.028], axis: [0.15, 1, 0.3] },
    { muscle: 'rectus_abdominis', center: [0.031, 1.08, 0.084], radii: [0.026, 0.105, 0.02], axis: [0, 1, 0.08] },
    { muscle: 'obliques', center: [p.waistX - 0.015, 1.05, 0.055], radii: [0.036, 0.085, 0.04], axis: [-0.25, 1, 0.1] },
    { muscle: 'deltoid_anterior', center: add(S, [-0.008, -0.03, 0.04]), radii: [0.032 * u, 0.058 * u, 0.03 * u], axis: [0.2, 1, 0.25] },
    { muscle: 'deltoid_lateral', center: add(S, [0.034, -0.032, 0]), radii: [0.034 * u, 0.062 * u, 0.04 * u], axis: [0.35, 1, 0] },
    { muscle: 'deltoid_posterior', center: add(S, [-0.008, -0.03, -0.042]), radii: [0.032 * u, 0.056 * u, 0.03 * u], axis: [0.2, 1, -0.25] },
    { muscle: 'trapezius_upper', center: lerp([0.025, 1.51, -0.03], add(S, [-0.03, 0.02, -0.01]), 0.5), radii: [0.03 * u, 0.085 * u, 0.03 * u], axis: sub(add(S, [-0.03, 0.02, -0.01]), [0.025, 1.51, -0.03]) },
    { muscle: 'trapezius_middle', center: [0.075, 1.375, -0.087], radii: [0.034, 0.072, 0.024], axis: [1, 0, -0.15] },
    { muscle: 'trapezius_lower', center: [0.045, 1.245, -0.09], radii: [0.03, 0.085, 0.02], axis: [-0.35, 1, 0] },
    { muscle: 'latissimus_dorsi', center: [p.ribX - 0.04, 1.19, -0.07], radii: [0.055 * u, 0.13, 0.035 * u], axis: [-0.4, 1, 0.1] },
    { muscle: 'erector_spinae', center: [0.028, 1.07, -0.088], radii: [0.022, 0.15, 0.025], axis: [0, 1, 0.05] },
    { muscle: 'biceps', center: add(lerp(S, E, 0.55), [0, 0, 0.03]), radii: [0.032 * u, 0.1, 0.033 * u], axis: sub(E, S) },
    { muscle: 'triceps', center: add(lerp(S, E, 0.45), [0, 0, -0.032]), radii: [0.032 * u, 0.12, 0.032 * u], axis: sub(E, S) },
    { muscle: 'brachialis', center: add(lerp(S, E, 0.8), [0.024, 0, 0.012]), radii: [0.018 * u, 0.045, 0.02 * u], axis: sub(E, S) },
    { muscle: 'forearm_flexors', center: add(lerp(E, W, 0.32), [-0.01, 0, 0.02]), radii: [0.026 * u, 0.095, 0.024 * u], axis: sub(W, E) },
    { muscle: 'forearm_extensors', center: add(lerp(E, W, 0.32), [0.012, 0, -0.018]), radii: [0.025 * u, 0.095, 0.024 * u], axis: sub(W, E) },
    { muscle: 'gluteus_maximus', center: [p.hipX - 0.005, 0.9, -0.075], radii: [0.08 * l, 0.09, 0.055 * l], axis: [0.2, 1, 0] },
    { muscle: 'gluteus_medius', center: [p.hipX + 0.045, 0.99, -0.02], radii: [0.045 * l, 0.055, 0.045 * l], axis: [0, 1, 0] },
    { muscle: 'hip_flexors', center: [p.hipX - 0.025, 0.89, 0.068], radii: [0.02 * l, 0.045, 0.016 * l], axis: [-0.3, 1, 0.2] },
    { muscle: 'quadriceps', center: add(lerp(P, K, 0.45), [0.004, 0, 0.03]), radii: [0.07 * l, 0.2, 0.06 * l], axis: sub(K, P) },
    { muscle: 'hamstrings', center: add(lerp(P, K, 0.5), [0, 0, -0.035]), radii: [0.058 * l, 0.18, 0.05 * l], axis: sub(K, P) },
    { muscle: 'adductors', center: add(lerp(P, K, 0.3), [-0.042, 0, 0]), radii: [0.035 * l, 0.14, 0.045 * l], axis: sub(K, P) },
    { muscle: 'gastrocnemius', center: add(lerp(K, A, 0.28), [0, 0, -0.032]), radii: [0.046 * l, 0.11, 0.043 * l], axis: sub(A, K) },
    { muscle: 'soleus', center: add(lerp(K, A, 0.55), [0, 0, -0.025]), radii: [0.038 * l, 0.11, 0.032 * l], axis: sub(A, K) },
    { muscle: 'tibialis_anterior', center: add(lerp(K, A, 0.4), [0.012, 0, 0.03]), radii: [0.02 * l, 0.14, 0.02 * l], axis: sub(A, K) },
  ]

  const muscles: MusclePart[] = left.flatMap((m) => [
    { ...m, id: `${m.muscle}_left`, side: 'left' as const },
    { ...m, center: mirror(m.center), axis: mirror(m.axis), id: `${m.muscle}_right`, side: 'right' as const },
  ])

  const limbs = (from: Vec3, to: Vec3, radius: number): BodyPart[] => [
    { shape: 'capsule', from, to, radius },
    { shape: 'capsule', from: mirror(from), to: mirror(to), radius },
  ]
  const body: BodyPart[] = [
    { shape: 'ellipsoid', part: { center: [0, 1.63, 0.01], radii: [0.085, 0.11, 0.1], axis: [0, 1, 0] } },
    { shape: 'capsule', from: [0, 1.44, -0.01], to: [0, 1.56, 0], radius: 0.05 },
    { shape: 'ellipsoid', part: { center: [0, 1.28, -0.005], radii: [p.ribX, 0.2, 0.1], axis: [0, 1, 0] } },
    { shape: 'ellipsoid', part: { center: [0, 1.06, 0], radii: [p.waistX, 0.14, 0.088], axis: [0, 1, 0] } },
    { shape: 'ellipsoid', part: { center: [0, 0.93, -0.005], radii: [p.hipX + 0.068, 0.1, 0.098], axis: [0, 1, 0] } },
    ...limbs(S, E, 0.038 * u),
    ...limbs(E, W, 0.031 * u),
    ...limbs(W, H, 0.026),
    ...limbs(P, K, 0.066 * l),
    ...limbs(K, A, 0.042 * l),
    ...limbs(A, T, 0.032),
  ]

  const s = p.scale
  return {
    variant,
    developmentAsset: true,
    height: 1.74 * s,
    focusY: 0.92 * s,
    muscles: muscles.map((m) => ({ ...m, center: scale(m.center, s), radii: scale(m.radii, s) })),
    body: body.map((b) => b.shape === 'capsule'
      ? { ...b, from: scale(b.from, s), to: scale(b.to, s), radius: b.radius * s }
      : { ...b, part: { ...b.part, center: scale(b.part.center, s), radii: scale(b.part.radii, s) } }),
  }
}

export const MESH_NAME = /^([a-z_]+)_(left|right)$/

export function validateMuscleMeshes(names: string[], required: MuscleId[]): { missing: MuscleId[]; unknown: string[] } {
  const found = new Set<string>()
  const unknown: string[] = []
  for (const n of names) {
    const m = MESH_NAME.exec(n)
    if (m && required.includes(m[1] as MuscleId)) found.add(m[1])
    else unknown.push(n)
  }
  return { missing: required.filter((id) => !found.has(id)), unknown }
}
