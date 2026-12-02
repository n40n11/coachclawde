import type { AnatomyModel } from '../types'
import type { MuscleId } from './muscleRegistry'
import { MUSCLE_MORPH } from './coachingConfig'

export type Vec3 = [number, number, number]
export type Side = 'left' | 'right'

export interface Grid {
  cols: number
  rows: number
  pos: Vec3[]
  normal: Vec3[]
  uv?: [number, number][]
  along?: number[]
  morphs?: Vec3[][]
}

export interface MusclePart {
  id: string
  muscle: MuscleId
  side: Side
  heads: Grid[]
  outline: Grid[]
}

export type DetailKind = 'muscle' | 'tendon'

export interface AnatomyFigure {
  variant: AnatomyModel
  developmentAsset: true
  height: number
  focusY: number
  muscles: MusclePart[]
  body: Grid[]
  details: { kind: DetailKind; grids: Grid[] }[]
}

export const MUSCLE_MORPH_GAIN = 0.6
const MUSCLE_LIFT = 0.0025
const OUTLINE_LIFT = 0.0012
const DETAIL_LIFT = 0.0018
const OUTLINE_GROW = { w: 0.055, s: 0.02 }
const SELECTED_GROW = { w: 0.32, s: 0.1 }
const FIBRE_REPEAT_M = 0.02
const SUPERELLIPSE = 2.5

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const mul = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2])
const unit = (a: Vec3): Vec3 => mul(a, 1 / (length(a) || 1))
const orth = (v: Vec3, d: Vec3): Vec3 => unit(sub(v, mul(d, dot(v, d))))
const mirror = (a: Vec3): Vec3 => [-a[0], a[1], a[2]]
const lerp2 = (a: [number, number], b: [number, number], t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const rad = (deg: number) => (deg * Math.PI) / 180
const se = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / SUPERELLIPSE)

function curve(xs: number[], ys: number[]) {
  const n = xs.length
  const slope = ys.map((_, i) => {
    const a = Math.max(0, i - 1)
    const b = Math.min(n - 1, i + 1)
    return (ys[b] - ys[a]) / (xs[b] - xs[a])
  })
  return (x: number) => {
    if (x <= xs[0]) return ys[0]
    if (x >= xs[n - 1]) return ys[n - 1]
    let i = 0
    while (x > xs[i + 1]) i++
    const h = xs[i + 1] - xs[i]
    const t = (x - xs[i]) / h
    const t2 = t * t
    const t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * slope[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * slope[i + 1]
  }
}

interface Surface {
  point(t: number, deg: number): Vec3
  centre(t: number): Vec3
  metres: number
}

function normalAt(s: Surface, t: number, deg: number): Vec3 {
  const e = 0.002 / s.metres
  const radial = sub(s.point(t, deg), s.centre(t))
  const n = cross(sub(s.point(t, deg + 1), s.point(t, deg - 1)), sub(s.point(t + e, deg), s.point(t - e, deg)))
  const out = length(n) < 1e-10 ? unit(radial) : unit(n)
  return dot(out, radial) < 0 ? mul(out, -1) : out
}

interface Proportions {
  shoulderX: number
  hipX: number
  torsoWidth: number[]
  upper: number
  lower: number
  scale: number
}

const TORSO_WIDTH_Y = [0.83, 0.98, 1.08, 1.22, 1.42, 1.62]

const PROPORTIONS: Record<AnatomyModel, Proportions> = {
  male: { shoulderX: 0.182, hipX: 0.095, torsoWidth: [1, 1, 1, 1, 1, 1], upper: 1, lower: 1, scale: 1 },
  female: { shoulderX: 0.162, hipX: 0.102, torsoWidth: [1.08, 1.07, 0.86, 0.88, 0.89, 0.9], upper: 0.84, lower: 0.97, scale: 0.94 },
}

const TORSO_SECTIONS: [number, number, number, number][] = [
  [0.815, 0.02, 0.012, 0.02],
  [0.84, 0.07, 0.04, 0.07],
  [0.88, 0.12, 0.055, 0.1],
  [0.93, 0.15, 0.07, 0.115],
  [0.98, 0.148, 0.085, 0.1],
  [1.04, 0.132, 0.09, 0.086],
  [1.1, 0.127, 0.095, 0.085],
  [1.16, 0.136, 0.1, 0.088],
  [1.22, 0.152, 0.106, 0.095],
  [1.29, 0.165, 0.11, 0.1],
  [1.36, 0.167, 0.107, 0.1],
  [1.42, 0.162, 0.09, 0.094],
  [1.455, 0.13, 0.068, 0.078],
  [1.485, 0.085, 0.058, 0.064],
  [1.515, 0.064, 0.055, 0.058],
  [1.555, 0.06, 0.052, 0.056],
  [1.59, 0.057, 0.05, 0.054],
  [1.62, 0.04, 0.035, 0.035],
]

const torsoY = curve([0.75, 1.0, 1.15, 1.6], [0.78, 1.03, 1.165, 1.615])

function torsoSurface(p: Proportions): Surface {
  const ys = TORSO_SECTIONS.map((s) => s[0])
  const width = curve(TORSO_WIDTH_Y, p.torsoWidth)
  const a = curve(ys, TORSO_SECTIONS.map((s) => s[1]))
  const zf = curve(ys, TORSO_SECTIONS.map((s) => s[2]))
  const zb = curve(ys, TORSO_SECTIONS.map((s) => s[3]))
  return {
    metres: 1,
    centre: (y) => [0, y, 0],
    point(y, deg) {
      const c = Math.cos(rad(deg))
      const s = Math.sin(rad(deg))
      const hips = clamp((1.05 - y) / 0.2, 0, 1)
      return [a(y) * width(y) * se(c), y, (s >= 0 ? zf(y) : zb(y) * (1 + 0.6 * (width(y) - 1) * hips)) * se(s)]
    },
  }
}

interface Tube extends Surface {
  cap0: number
  cap1: number
  from: Vec3
  dir: Vec3
  lateral: Vec3
  front: Vec3
  len: number
}

function tubeSurface(from: Vec3, to: Vec3, rx: number[], rz: number[], frontRef: Vec3 = [0, 0, 1], latRef: Vec3 = [1, 0, 0]): Tube {
  const dir = unit(sub(to, from))
  const len = length(sub(to, from))
  const lateral = orth(latRef, dir)
  const front = orth(orth(frontRef, dir), lateral)
  const knots = rx.map((_, i) => i / (rx.length - 1))
  const fx = curve(knots, rx)
  const fz = curve(knots, rz)
  const cap0 = Math.max(rx[0], rz[0]) / len
  const cap1 = Math.max(rx[rx.length - 1], rz[rz.length - 1]) / len
  const dome = (t: number) => t < 0 ? Math.sqrt(Math.max(0, 1 - (t / cap0) ** 2)) : t > 1 ? Math.sqrt(Math.max(0, 1 - ((t - 1) / cap1) ** 2)) : 1
  const centre = (t: number) => add(from, mul(dir, t * len))
  return {
    metres: len, cap0, cap1, from, dir, lateral, front, len, centre,
    point(t, deg) {
      const k = dome(t)
      const tc = clamp(t, 0, 1)
      return add(centre(t), add(mul(lateral, fx(tc) * k * Math.cos(rad(deg))), mul(front, fz(tc) * k * Math.sin(rad(deg)))))
    },
  }
}

function surfaceGrid(s: Surface, t0: number, t1: number, rows: number, cols: number): Grid {
  const pos: Vec3[] = []
  const normal: Vec3[] = []
  for (let i = 0; i <= rows; i++) {
    const t = t0 + ((t1 - t0) * i) / rows
    for (let j = 0; j <= cols; j++) {
      const deg = (360 * j) / cols
      pos.push(s.point(t, deg))
      normal.push(normalAt(s, t, deg))
    }
  }
  return { rows: rows + 1, cols: cols + 1, pos, normal }
}

function tubeGrid(s: Tube, rows = 36, cols = 32): Grid {
  return surfaceGrid(s, -s.cap0 * 0.995, 1 + s.cap1 * 0.995, rows, cols)
}

function ellipsoidGrid(centre: Vec3, radii: Vec3, shape: (u: Vec3) => Vec3 = (u) => u, rows = 20, cols = 28): Grid {
  const at = (phi: number, th: number): Vec3 => {
    const v = shape([Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th)])
    return add(centre, [v[0] * radii[0], v[1] * radii[1], v[2] * radii[2]])
  }
  const pos: Vec3[] = []
  const normal: Vec3[] = []
  const e = 1e-3
  for (let i = 0; i <= rows; i++) {
    const phi = Math.PI * (0.002 + (0.996 * i) / rows)
    for (let j = 0; j <= cols; j++) {
      const th = (2 * Math.PI * j) / cols
      const p = at(phi, th)
      const n = unit(cross(sub(at(phi + e, th), at(phi - e, th)), sub(at(phi, th + e), at(phi, th - e))))
      pos.push(p)
      normal.push(dot(n, sub(p, centre)) < 0 ? mul(n, -1) : n)
    }
  }
  return { rows: rows + 1, cols: cols + 1, pos, normal }
}

type UV = [number, number]

interface HeadOptions {
  lift?: number
  belly?: number
  bulge?: number
  pw?: number
  ps?: number
}

type HeadSpec = [SurfaceKey, UV, UV, UV, UV, number, HeadOptions?]

function patch(surf: Surface, spec: HeadSpec, thicknessScale: number, mode: 'muscle' | 'outline' | 'detail', spread = 1): Grid {
  const torso = spec[0] === 'torso'
  const [, a0, a1, b0, b1, thick, o = {}] = spec
  const T = thick * thicknessScale
  const belly = o.belly ?? 0.45
  const bulge = o.bulge ?? 0.12
  const pw = o.pw ?? 0.42
  const ps = o.ps ?? 0.7
  const k = Math.log(0.5) / Math.log(belly)
  const alongShape = (s: number) => s <= 0 || s >= 1 ? 0 : Math.sin(Math.PI * s ** k) ** ps
  const shape = (s: number, w: number) => alongShape(s) * Math.max(0, 1 - w * w) ** pw
  const baseShrink = 1 - MUSCLE_MORPH.baseline * MUSCLE_MORPH_GAIN
  const NS = 22
  const NW = 12
  const at = (s: number, w: number) => {
    const L = lerp2(a0, b0, s)
    const R = lerp2(a1, b1, s)
    const c = lerp2(L, R, 0.5)
    const widen = 1 + bulge * Math.sin(Math.PI * clamp(s, 0, 1))
    const tw = lerp2(c, R, w * widen * spread)
    if (torso) tw[0] = torsoY(tw[0])
    return { p: surf.point(tw[0], tw[1]), n: normalAt(surf, tw[0], tw[1]) }
  }
  const pos: Vec3[] = []
  const normal: Vec3[] = []
  const uv: [number, number][] = []
  const along: number[] = []
  const dev: Vec3[] = []
  const sel: Vec3[] = []
  const place = (sv: number, wv: number, heightFactor: number, lift: number) => {
    const { p, n } = at(sv, wv)
    const h = shape(sv, wv) * T
    return { p: add(p, mul(n, lift + (o.lift ?? 0) + h * heightFactor)), n, h }
  }
  for (let i = 0; i <= NS; i++) {
    const s0 = i / NS
    const halfWidth = length(sub(at(s0, 1).p, at(s0, -1).p)) / 2
    for (let j = 0; j <= NW; j++) {
      const w0 = -1 + (2 * j) / NW
      if (mode === 'outline') {
        const grow = (g: { w: number; s: number }) => [-g.s + s0 * (1 + 2 * g.s), w0 * (1 + g.w)] as const
        const [sn, wn] = grow(OUTLINE_GROW)
        const [ss, ws] = grow(SELECTED_GROW)
        const normalPlace = place(sn, wn, 0.7 * baseShrink, OUTLINE_LIFT)
        const selectedPlace = place(ss, ws, 0.7 * baseShrink, OUTLINE_LIFT)
        pos.push(normalPlace.p)
        normal.push(normalPlace.n)
        dev.push(mul(normalPlace.n, 0.7 * normalPlace.h * MUSCLE_MORPH_GAIN))
        sel.push(sub(selectedPlace.p, normalPlace.p))
      } else {
        const lift = mode === 'detail' ? DETAIL_LIFT : MUSCLE_LIFT
        const placed = place(s0, w0, mode === 'detail' ? 1 : baseShrink, lift)
        pos.push(placed.p)
        normal.push(placed.n)
        uv.push([(w0 * halfWidth) / FIBRE_REPEAT_M, s0])
        along.push(s0)
        dev.push(mul(placed.n, placed.h * MUSCLE_MORPH_GAIN))
      }
    }
  }
  const grid: Grid = { rows: NS + 1, cols: NW + 1, pos, normal }
  if (mode === 'outline') grid.morphs = [dev, sel]
  if (mode === 'muscle') Object.assign(grid, { uv, along, morphs: [dev] })
  if (mode === 'detail') grid.uv = uv
  return grid
}

type SurfaceKey = 'torso' | 'arm' | 'fore' | 'thigh' | 'shin'

const MUSCLE_SPECS: Partial<Record<MuscleId, HeadSpec[]>> = {
  pectoralis_upper: [['torso', [1.392, 88.5], [1.442, 58], [1.372, 19], [1.393, 21], 0.018, { belly: 0.45, bulge: 0.05 }]],
  pectoralis_lower: [['torso', [1.396, 88.6], [1.238, 88], [1.386, 18], [1.345, 12], 0.025, { belly: 0.4, bulge: 0.06, pw: 0.5 }]],
  serratus_anterior: [0, 1, 2, 3].map((k): HeadSpec => {
    const y = 1.285 - 0.028 * k
    return ['torso', [y - 0.002, 38 - 3 * k], [y - 0.024, 40 - 3 * k], [y + 0.03, 2], [y + 0.01, 2], 0.005, { lift: 0.0015, belly: 0.45, bulge: 0.15, pw: 0.6, ps: 0.6 }]
  }),
  rectus_abdominis: ([[1.236, 1.168, 70], [1.16, 1.092, 70], [1.084, 1.012, 71], [1.004, 0.872, 76]] as const).map(([top, bottom, lateral]): HeadSpec =>
    ['torso', [top, 88.6], [top, 69.5], [bottom, 88.6], [bottom, lateral], 0.013, { belly: 0.5, bulge: 0.04, pw: 0.45, ps: 0.4 }]),
  obliques: [['torso', [1.27, 6], [0.98, -22], [1.232, 64], [0.935, 70], 0.011, { belly: 0.45, bulge: 0.04, pw: 0.5, ps: 0.5 }]],
  latissimus_dorsi: [['torso', [1.222, -75], [0.99, -50], [1.375, -6], [1.335, 2], 0.016, { belly: 0.35, bulge: 0.1, pw: 0.55, ps: 0.6 }]],
  trapezius_upper: [['torso', [1.565, -88.5], [1.47, -88.5], [1.44, 22], [1.428, -35], 0.013, { belly: 0.4, bulge: 0.08, pw: 0.55, ps: 0.6 }]],
  trapezius_middle: [['torso', [1.47, -88.5], [1.355, -88.5], [1.428, -35], [1.396, -46], 0.01, { belly: 0.4, bulge: 0.04 }]],
  trapezius_lower: [['torso', [1.355, -88.5], [1.2, -88.5], [1.396, -46], [1.386, -58], 0.009, { belly: 0.45, bulge: 0.04 }]],
  erector_spinae: [['torso', [0.9, -87.5], [0.92, -68], [1.19, -87.5], [1.19, -79], 0.016, { belly: 0.4, bulge: 0.1, pw: 0.6, ps: 0.5 }]],
  gluteus_maximus: [['torso', [0.99, -62], [0.835, -88.5], [0.89, -8], [0.8, -30], 0.03, { belly: 0.45, bulge: 0.1, pw: 0.55, ps: 0.6 }]],
  gluteus_medius: [['torso', [1.0, -48], [0.99, -5], [0.915, -14], [0.905, -2], 0.016, { belly: 0.4, bulge: 0.05 }]],
  hip_flexors: [
    ['torso', [0.965, 44], [0.95, 64], [0.8, 50], [0.81, 72], 0.012, { belly: 0.45, bulge: 0.1 }],
    ['thigh', [-0.04, 100], [-0.04, 132], [0.26, 135], [0.27, 148], 0.012, { belly: 0.4, bulge: 0.05 }],
  ],
  quadriceps: [
    ['thigh', [-0.06, -30], [-0.07, 70], [0.9, 55], [0.93, 82], 0.028, { belly: 0.45, bulge: 0.1 }],
    ['thigh', [-0.09, 70], [-0.09, 108], [0.93, 84], [0.93, 98], 0.026, { belly: 0.4, bulge: 0.35 }],
    ['thigh', [0.42, 110], [0.45, 150], [0.95, 98], [0.88, 165], 0.027, { belly: 0.72, bulge: 0.25 }],
  ],
  adductors: [
    ['thigh', [-0.01, 150], [-0.02, 205], [0.62, 160], [0.66, 185], 0.022, { belly: 0.35, bulge: 0.1 }],
    ['thigh', [0.05, 205], [0.05, 225], [0.93, 185], [0.95, 198], 0.012, { belly: 0.35, bulge: 0.2 }],
    ['thigh', [0.04, 222], [0.04, 262], [0.68, 196], [0.72, 214], 0.02, { belly: 0.4, bulge: 0.1 }],
  ],
  hamstrings: [
    ['thigh', [0.1, -45], [0.1, -97], [0.93, -15], [0.93, -72], 0.026, { belly: 0.5, bulge: 0.15 }],
    ['thigh', [0.1, -97], [0.1, -145], [0.92, -110], [0.94, -175], 0.026, { belly: 0.5, bulge: 0.15 }],
  ],
  gastrocnemius: [
    ['shin', [-0.04, -45], [-0.04, -92], [0.55, -75], [0.58, -93], 0.032, { belly: 0.3, bulge: 0.3 }],
    ['shin', [-0.04, -94], [-0.04, -150], [0.6, -95], [0.62, -122], 0.034, { belly: 0.3, bulge: 0.3 }],
  ],
  soleus: [['shin', [0.18, -5], [0.18, -178], [0.88, -70], [0.88, -115], 0.02, { belly: 0.5, bulge: 0.05, pw: 0.4 }]],
  tibialis_anterior: [['shin', [0.04, 45], [0.04, 92], [0.86, 92], [0.83, 108], 0.018, { belly: 0.3, bulge: 0.2 }]],
  deltoid_anterior: [['arm', [-0.12, 60], [-0.11, 128], [0.43, 15], [0.46, 38], 0.017, { belly: 0.4, bulge: 0.1 }]],
  deltoid_lateral: [['arm', [-0.15, -28], [-0.15, 58], [0.47, -8], [0.47, 14], 0.018, { belly: 0.4, bulge: 0.15 }]],
  deltoid_posterior: [['arm', [-0.11, -120], [-0.13, -30], [0.43, -30], [0.46, -10], 0.016, { belly: 0.4, bulge: 0.1 }]],
  biceps: [
    ['arm', [0.12, 66], [0.12, 96], [0.9, 90], [0.9, 100], 0.028, { belly: 0.55, bulge: 0.3 }],
    ['arm', [0.14, 98], [0.14, 130], [0.9, 100], [0.9, 112], 0.027, { belly: 0.55, bulge: 0.3 }],
  ],
  brachialis: [
    ['arm', [0.42, -5], [0.42, 40], [0.98, 50], [0.98, 92], 0.014, { belly: 0.55 }],
    ['arm', [0.5, 135], [0.5, 165], [0.98, 118], [0.98, 135], 0.012, { belly: 0.55 }],
  ],
  triceps: [
    ['arm', [0.06, -160], [0.06, -118], [0.88, -108], [0.88, -88], 0.026, { belly: 0.42, bulge: 0.15 }],
    ['arm', [0.08, -100], [0.1, -15], [0.72, -88], [0.78, -5], 0.026, { belly: 0.4, bulge: 0.1 }],
    ['arm', [0.55, -158], [0.55, -118], [0.95, -112], [0.95, -98], 0.016],
  ],
  forearm_extensors: [
    ['arm', [0.6, 15], [0.6, 48], [1.1, 30], [1.1, 62], 0.016, { belly: 0.65, bulge: 0.1 }],
    ['fore', [-0.12, 18], [-0.12, 58], [0.85, 62], [0.85, 78], 0.02, { belly: 0.25, bulge: 0.15 }],
    ['fore', [-0.02, -12], [-0.02, 18], [0.8, 28], [0.8, 44], 0.016, { belly: 0.3 }],
    ['fore', [0.02, -85], [0.02, -14], [0.85, -35], [0.85, -5], 0.015, { belly: 0.3 }],
  ],
  forearm_flexors: [
    ['fore', [-0.02, 148], [-0.02, 170], [0.48, 98], [0.5, 112], 0.016, { belly: 0.35 }],
    ['fore', [0.02, 128], [0.02, 148], [0.82, 95], [0.82, 108], 0.016, { belly: 0.3, bulge: 0.15 }],
    ['fore', [0.02, 150], [0.02, 215], [0.85, 125], [0.85, 170], 0.018, { belly: 0.3 }],
  ],
}

const DETAIL_SPECS: { kind: DetailKind; spec: HeadSpec }[] = [
  { kind: 'muscle', spec: ['torso', [1.54, -14], [1.538, 10], [1.455, 86], [1.45, 72], 0.007, { belly: 0.45, bulge: 0.1 }] },
  { kind: 'muscle', spec: ['torso', [1.42, -62], [1.31, -64], [1.405, -18], [1.35, -14], 0.008, { belly: 0.4, bulge: 0.1 }] },
  { kind: 'muscle', spec: ['torso', [1.31, -64], [1.28, -58], [1.37, -8], [1.345, -6], 0.012, { belly: 0.45, bulge: 0.15 }] },
  { kind: 'muscle', spec: ['torso', [0.985, 12], [0.975, 40], [0.8, 8], [0.8, 34], 0.012, { belly: 0.45, bulge: 0.1 }] },
  { kind: 'muscle', spec: ['thigh', [-0.04, 15], [-0.04, 55], [0.32, -5], [0.32, 20], 0.014, { belly: 0.4, bulge: 0.15 }] },
  { kind: 'muscle', spec: ['thigh', [-0.04, 55], [-0.04, 80], [0.97, 168], [0.97, 185], 0.008, { belly: 0.5, bulge: 0.1, ps: 0.4 }] },
  { kind: 'muscle', spec: ['shin', [0.05, 10], [0.05, 42], [0.8, 10], [0.8, 25], 0.012, { belly: 0.35 }] },
  { kind: 'tendon', spec: ['torso', [0.93, -89.5], [0.93, -55], [1.16, -89.5], [1.16, -76], 0.003, { pw: 0.2, ps: 0.2 }] },
  { kind: 'tendon', spec: ['torso', [0.87, 89.5], [0.87, 66], [1.27, 89.5], [1.27, 66], 0.002, { pw: 0.2, ps: 0.2 }] },
  { kind: 'tendon', spec: ['shin', [0.55, -100], [0.55, -80], [1.05, -96], [1.05, -84], 0.006, { belly: 0.6, pw: 0.4, ps: 0.3 }] },
  { kind: 'tendon', spec: ['thigh', [0.05, -35], [0.05, -5], [0.98, -10], [0.98, 10], 0.005, { belly: 0.5, pw: 0.4, ps: 0.3 }] },
  { kind: 'tendon', spec: ['thigh', [0.86, 70], [0.86, 115], [1.06, 78], [1.06, 102], 0.006, { belly: 0.6, pw: 0.4, ps: 0.3 }] },
  { kind: 'tendon', spec: ['shin', [-0.06, 78], [-0.06, 102], [0.14, 82], [0.14, 98], 0.005, { belly: 0.4, pw: 0.4, ps: 0.3 }] },
  { kind: 'tendon', spec: ['arm', [0.6, -105], [0.6, -70], [1.02, -100], [1.02, -80], 0.006, { belly: 0.6, pw: 0.4, ps: 0.3 }] },
  { kind: 'tendon', spec: ['shin', [0.06, 98], [0.06, 150], [0.95, 102], [0.95, 140], 0.002, { pw: 0.2, ps: 0.15 }] },
  { kind: 'tendon', spec: ['torso', [1.24, 89.5], [1.24, 81], [1.44, 89.5], [1.44, 80], 0.002, { pw: 0.2, ps: 0.15 }] },
  { kind: 'tendon', spec: ['torso', [1.452, 86], [1.437, 86], [1.452, 8], [1.438, 8], 0.004, { pw: 0.5, ps: 0.2 }] },
  { kind: 'tendon', spec: ['fore', [-0.14, -110], [-0.14, -60], [0.12, -100], [0.12, -75], 0.004, { pw: 0.4, ps: 0.3 }] },
  { kind: 'tendon', spec: ['fore', [0.7, 60], [0.7, 130], [1.02, 70], [1.02, 120], 0.004, { belly: 0.6, pw: 0.3, ps: 0.3 }] },
]

const bump = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2)

function head(): Grid[] {
  const shape = ([x, y, z]: Vec3): Vec3 => {
    const jaw = y < 0 ? 1 - 0.32 * (-y) ** 1.3 : 1
    const back = z < 0 ? 1.07 - 0.15 * Math.max(0, -y) : 1
    const chin = z > 0 && y < -0.55 ? 1 + 0.25 * (-y - 0.55) : 1
    let face = 0
    let eye = 0
    if (z > 0) {
      const ax = Math.abs(x)
      const noseProfile = y > 0.22 ? 0 : y > -0.22 ? (0.22 - y) / 0.44 : Math.max(0, 1 - (-0.22 - y) / 0.08)
      face = -0.04 * bump(ax, y, 0.36, 0.1, 0.15, 0.1)
        + 0.03 * bump(ax, y, 0.34, 0.26, 0.22, 0.06)
        + 0.025 * bump(ax, y, 0.55, -0.08, 0.14, 0.14)
        + 0.14 * noseProfile * Math.exp(-((x / (0.05 + 0.05 * noseProfile)) ** 2))
        + 0.012 * bump(ax, y, 0, -0.43, 0.16, 0.035)
        - 0.008 * bump(ax, y, 0, -0.48, 0.2, 0.012)
        + 0.012 * bump(ax, y, 0, -0.53, 0.14, 0.03)
        - 0.02 * bump(ax, y, 0.42, -0.35, 0.12, 0.16)
      face *= z
      eye = 0.03 * bump(ax, y, 0.36, 0.1, 0.085, 0.055) * z
    }
    const k = 1 + face + eye
    return [x * jaw * k, y * k, z * back * chin * k]
  }
  return [
    ellipsoidGrid([0, 1.625, 0.01], [0.08, 0.108, 0.1], shape, 56, 72),
  ]
}

function handGrids(wrist: Vec3, along: Vec3, u: number): Grid[] {
  const palmEnd = add(wrist, mul(along, 0.095))
  const palm = tubeSurface(wrist, palmEnd, [0.026, 0.04, 0.043, 0.041].map((r) => r * u), [0.017, 0.017, 0.015, 0.013].map((r) => r * u), [0, 0, 1])
  const fingers: [number, number, number][] = [[0.03, 0.084, 0.0095], [0.01, 0.094, 0.0098], [-0.01, 0.088, 0.0093], [-0.03, 0.07, 0.0082]]
  const grids = [tubeGrid(palm, 16, 24)]
  for (const [offset, len, r] of fingers) {
    const base = add(add(palmEnd, mul(palm.lateral, offset * u)), mul(along, -0.008))
    const tip = add(add(base, mul(along, len)), mul(palm.front, 0.012))
    grids.push(tubeGrid(tubeSurface(base, tip, [r, r * 0.95, r * 0.8], [r * 0.9, r * 0.85, r * 0.75], [0, 0, 1]), 12, 12))
  }
  const thumbBase = add(add(add(wrist, mul(along, 0.03)), mul(palm.lateral, 0.03 * u)), mul(palm.front, 0.01))
  const thumbDir = unit(add(add(mul(along, 0.6), mul(palm.lateral, 0.6)), mul(palm.front, 0.45)))
  grids.push(tubeGrid(tubeSurface(thumbBase, add(thumbBase, mul(thumbDir, 0.068)), [0.013, 0.011, 0.009], [0.012, 0.01, 0.0085], [0, 0, 1]), 12, 12))
  return grids
}

function mirrorGrid(g: Grid): Grid {
  return {
    ...g,
    pos: g.pos.map(mirror),
    normal: g.normal.map(mirror),
    morphs: g.morphs?.map((m) => m.map(mirror)),
  }
}

function scaleGrid(g: Grid, s: number): Grid {
  return { ...g, pos: g.pos.map((p) => mul(p, s)), morphs: g.morphs?.map((m) => m.map((d) => mul(d, s))) }
}

export function anatomyFigure(variant: AnatomyModel): AnatomyFigure {
  const p = PROPORTIONS[variant]
  const u = p.upper
  const l = p.lower
  const S: Vec3 = [p.shoulderX, 1.43, -0.01]
  const E = add(S, mul(unit([Math.sin(rad(9)), -Math.cos(rad(9)), -0.06]), 0.29))
  const forearmDir = unit([Math.sin(rad(16)), -Math.cos(rad(16)), 0.08])
  const W = add(E, mul(forearmDir, 0.26))
  const P: Vec3 = [p.hipX, 0.935, 0]
  const K: Vec3 = [p.hipX + 0.006, 0.505, 0.01]
  const A: Vec3 = [p.hipX + 0.01, 0.085, -0.02]

  const surfaces: Record<SurfaceKey, Surface> = {
    torso: torsoSurface(p),
    arm: tubeSurface(S, E, [0.053, 0.048, 0.044, 0.038, 0.035].map((r) => r * u), [0.05, 0.047, 0.044, 0.037, 0.034].map((r) => r * u)),
    fore: tubeSurface(E, W, [0.038, 0.041, 0.035, 0.028, 0.026].map((r) => r * u), [0.035, 0.035, 0.029, 0.021, 0.018].map((r) => r * u)),
    thigh: tubeSurface(P, K, [0.086, 0.082, 0.072, 0.059, 0.05].map((r) => r * l), [0.087, 0.081, 0.071, 0.057, 0.05].map((r) => r * l)),
    shin: tubeSurface(K, A, [0.052, 0.054, 0.046, 0.035, 0.03].map((r) => r * l), [0.052, 0.056, 0.048, 0.033, 0.027].map((r) => r * l)),
  }
  const spread: Record<SurfaceKey, number> = { torso: 1.06, arm: 1.3, fore: 1.5, thigh: 1.42, shin: 1.3 }
  const scaleFor = (k: SurfaceKey) => k === 'arm' || k === 'fore' ? u : k === 'thigh' || k === 'shin' ? l : 1

  const heel: Vec3 = [A[0], 0.038, A[2] - 0.03]
  const toe: Vec3 = [A[0] + 0.014, 0.02, A[2] + 0.19]
  const foot = tubeSurface(heel, toe, [0.026, 0.034, 0.041, 0.04, 0.02].map((r) => r * l), [0.031, 0.038, 0.03, 0.016, 0.008].map((r) => r * l), [0, 1, 0])

  const toes = [0, 1, 2, 3, 4].map((i) => {
    const base = add(foot.centre(0.82), add(mul(foot.lateral, (-0.026 + 0.012 * i) * l), mul(foot.front, -0.002)))
    const r = (i === 0 ? 0.0115 : 0.0085 - 0.0006 * i) * l
    const len = (i === 0 ? 0.06 : 0.052 - 0.005 * i) * l
    return tubeGrid(tubeSurface(base, add(base, add(mul(foot.dir, len), mul(foot.front, -0.006))), [r, r, r * 0.9], [r * 0.8, r * 0.8, r * 0.7], [0, 1, 0]), 10, 12)
  })
  const leftBody: Grid[] = [
    ...toes,
    tubeGrid(surfaces.arm as Tube),
    tubeGrid(surfaces.fore as Tube),
    tubeGrid(surfaces.thigh as Tube),
    tubeGrid(surfaces.shin as Tube),
    tubeGrid(foot, 24, 24),
    ...handGrids(W, forearmDir, u),
    ellipsoidGrid(add(K, [0, -0.005, 0.038 * l]), [0.02 * l, 0.025 * l, 0.012 * l], undefined, 12, 16),
    ellipsoidGrid([0.075, 1.612, -0.008], [0.009, 0.025, 0.015], undefined, 10, 12),
  ]
  const body: Grid[] = [
    surfaceGrid(surfaces.torso, TORSO_SECTIONS[0][0], TORSO_SECTIONS[TORSO_SECTIONS.length - 1][0], 72, 64),
    ...head(),
    ...leftBody,
    ...leftBody.map(mirrorGrid),
  ]

  const muscles: MusclePart[] = []
  for (const [muscle, heads] of Object.entries(MUSCLE_SPECS) as [MuscleId, HeadSpec[]][]) {
    const grids = heads.map((h) => patch(surfaces[h[0]], h, scaleFor(h[0]), 'muscle', spread[h[0]]))
    const outline = heads.map((h) => patch(surfaces[h[0]], h, scaleFor(h[0]), 'outline', spread[h[0]]))
    muscles.push({ id: `${muscle}_left`, muscle, side: 'left', heads: grids, outline })
    muscles.push({ id: `${muscle}_right`, muscle, side: 'right', heads: grids.map(mirrorGrid), outline: outline.map(mirrorGrid) })
  }

  const details = (['muscle', 'tendon'] as const).map((kind) => {
    const left = DETAIL_SPECS.filter((d) => d.kind === kind).map((d) => patch(surfaces[d.spec[0]], d.spec, scaleFor(d.spec[0]), 'detail'))
    return { kind, grids: [...left, ...left.map(mirrorGrid)] }
  })

  const s = p.scale
  return {
    variant,
    developmentAsset: true,
    height: 1.74 * s,
    focusY: 0.92 * s,
    muscles: muscles.map((m) => ({ ...m, heads: m.heads.map((g) => scaleGrid(g, s)), outline: m.outline.map((g) => scaleGrid(g, s)) })),
    body: body.map((g) => scaleGrid(g, s)),
    details: details.map((d) => ({ ...d, grids: d.grids.map((g) => scaleGrid(g, s)) })),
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
