import type { CardioType, Effort, RecentResult } from '../types'
import { DEFAULT_RUN_PACE_S_PER_KM, EFFORT_FEEL, MODALITY_SPEED_FACTOR, ZONE_VDOT_FRACTION } from './coachingConfig'
import { formatClock } from './cardioUtils'
import { M_PER_MI, type DistanceUnit } from './units'


const vo2 = (v: number) => -4.6 + 0.182258 * v + 0.000104 * v * v
const fractionAt = (minutes: number) =>
  0.8 + 0.1894393 * Math.exp(-0.012778 * minutes) + 0.2989558 * Math.exp(-0.1932605 * minutes)

export function vdot(meters: number, seconds: number): number {
  const minutes = seconds / 60
  return vo2(meters / minutes) / fractionAt(minutes)
}

function speedForVo2(o2: number): number {
  const a = 0.000104, b = 0.182258, c = -4.6 - o2
  return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a)
}

export function paceAtFraction(v: number, fraction: number): number {
  return 60000 / speedForVo2(v * fraction)
}

export function predictSeconds(meters: number, v: number): number {
  let lo = 60, hi = 60 * 60 * 12
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2
    if (vdot(meters, mid) > v) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

export function riegelSeconds(fromMeters: number, fromSeconds: number, toMeters: number): number {
  return fromSeconds * Math.pow(toMeters / fromMeters, 1.06)
}

export interface RunZones {
  vdot: number
  easy: [number, number]
  steady: number
  marathon: number
  threshold: number
  interval: number
  repetition: number
}

export function runZones(result: RecentResult, offsetPct = 0): RunZones {
  const v = vdot(result.meters, result.seconds)
  const k = 1 - offsetPct / 100
  const at = (f: number) => paceAtFraction(v, f) * k
  return {
    vdot: v,
    easy: [at(ZONE_VDOT_FRACTION.easy[0]), at(ZONE_VDOT_FRACTION.easy[1])],
    steady: at(ZONE_VDOT_FRACTION.steady),
    marathon: at(ZONE_VDOT_FRACTION.marathon),
    threshold: at(ZONE_VDOT_FRACTION.threshold),
    interval: at(ZONE_VDOT_FRACTION.interval),
    repetition: at(ZONE_VDOT_FRACTION.repetition),
  }
}

export function zonePace(z: RunZones, effort: Effort): number | null {
  switch (effort) {
    case 'easy': return (z.easy[0] + z.easy[1]) / 2
    case 'recovery': return z.easy[1] * 1.08
    case 'steady': return z.steady
    case 'marathon': return z.marathon
    case 'threshold': return z.threshold
    case 'interval': return z.interval
    case 'repetition': return z.repetition
    case 'sprint': return z.repetition * 0.92
  }
}

const perUnit = (secPerKm: number, d: DistanceUnit) => formatClock(d === 'mi' ? (secPerKm * M_PER_MI) / 1000 : secPerKm)
export const formatPace = (secPerKm: number, d: DistanceUnit = 'km') => `${perUnit(secPerKm, d)}/${d}`

export function describeZones(z: RunZones, d: DistanceUnit = 'km'): string {
  const p = (secPerKm: number) => perUnit(secPerKm, d)
  return [
    `easy ${p(z.easy[0])}–${p(z.easy[1])}/${d}`,
    `marathon ${p(z.marathon)}`,
    `threshold ${p(z.threshold)}`,
    `interval ${p(z.interval)}`,
    `repetition ${p(z.repetition)}`,
  ].join(' · ')
}

export function describeDistance(meters: number): string {
  if (meters === 5000) return '5K'
  if (meters === 10000) return '10K'
  if (Math.abs(meters - 21097.5) < 1) return 'half marathon'
  if (Math.abs(meters - 42195) < 1) return 'marathon'
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${+(meters / 1000).toFixed(1)} km`
}

export function estimateSeconds(meters: number, effort: Effort, modality: CardioType, zones?: RunZones): number {
  const runPace = (modality === 'run' && zones ? zonePace(zones, effort) : null) ?? DEFAULT_RUN_PACE_S_PER_KM[effort]
  return (meters / 1000) * runPace / MODALITY_SPEED_FACTOR[modality]
}

export function resolveTarget(
  effort: Effort,
  modality: CardioType,
  zones: RunZones | undefined,
  meters?: number,
  d: DistanceUnit = 'km',
): { primary: string; secondary?: string } {
  if (modality === 'run' && zones) {
    if (effort === 'easy') return { primary: `${perUnit(zones.easy[0], d)}–${formatPace(zones.easy[1], d)}` }
    if (effort === 'recovery') return { primary: 'Very easy', secondary: EFFORT_FEEL.recovery.feel }
    const pace = zonePace(zones, effort)!
    return {
      primary: formatPace(pace, d),
      secondary: meters ? `aim ≈ ${formatClock((meters / 1000) * pace)}` : undefined,
    }
  }
  const f = EFFORT_FEEL[effort]
  return { primary: f.rpe, secondary: f.feel }
}
