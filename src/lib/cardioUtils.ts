import type { CardioType } from '../types'
import type { DistanceUnit } from './units'

export function cardioLabel(type: CardioType): string {
  switch (type) {
    case 'run': return 'Run'
    case 'row': return 'Row'
    case 'bike': return 'Bike'
    case 'swim': return 'Swim'
    default: return 'Cardio'
  }
}

export function distanceUnit(type: CardioType, d: DistanceUnit = 'km'): DistanceUnit | 'm' {
  return type === 'row' || type === 'swim' ? 'm' : d
}

const METERS_PER: Record<DistanceUnit | 'm', number> = { m: 1, km: 1000, mi: 1609.344 }

export function distanceToMeters(type: CardioType, value: number, d: DistanceUnit = 'km'): number {
  return value * METERS_PER[distanceUnit(type, d)]
}

export function metersToDistance(type: CardioType, meters: number, d: DistanceUnit = 'km'): number {
  return meters / METERS_PER[distanceUnit(type, d)]
}

function fmtPace(secondsPer: number): string {
  const total = Math.round(secondsPer)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

export function computeSplit(
  type: CardioType,
  meters: number | undefined,
  seconds: number | undefined,
  d: DistanceUnit = 'km',
): string | null {
  if (!meters || !seconds || meters <= 0 || seconds <= 0) return null
  const per = METERS_PER[d]
  switch (type) {
    case 'run':
    case 'other':
      return `${fmtPace(seconds / (meters / per))}/${d}`
    case 'row':
      return `${fmtPace(seconds / (meters / 500))}/500m`
    case 'swim':
      return `${fmtPace(seconds / (meters / 100))}/100m`
    case 'bike': {
      const speed = (meters / per) / (seconds / 3600)
      return `${speed.toFixed(1)} ${d === 'mi' ? 'mph' : 'km/h'}`
    }
  }
}

export function inferCardioType(text: string): CardioType {
  const t = text.toLowerCase()
  if (/\b(row|erg|rower|c2|concept2)\b/.test(t)) return 'row'
  if (/\b(bike|cycl|ride|spin|watt)\b/.test(t)) return 'bike'
  if (/\b(swim|pool|laps)\b/.test(t)) return 'swim'
  if (/\b(run|jog|tempo|track)\b/.test(t)) return 'run'
  return 'run'
}

export function parseDurationToSeconds(t: string): number | null {
  const trimmed = t.trim()
  if (!trimmed) return null
  const parts = trimmed.split(':').map((p) => Number(p))
  if (parts.some((n) => Number.isNaN(n))) return null
  if (parts.length === 1) return parts[0]
  if (parts.length === 2) return parts[0] * 60 + parts[1]
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
  return null
}

export function parseDistanceToMeters(text: string | undefined): number | null {
  if (!text) return null
  const m = text.trim().toLowerCase().match(/^(\d+(?:\.\d+)?)\s*(km|k|m|metres|meters|mi|mile|miles)?$/)
  if (!m) return null
  const n = Number(m[1])
  if (!(n > 0)) return null
  switch (m[2]) {
    case 'km':
    case 'k':
      return Math.round(n * 1000)
    case 'mi':
    case 'mile':
    case 'miles':
      return Math.round(n * 1609.344)
    case undefined:
      return n < 100 ? Math.round(n * 1000) : Math.round(n)
    default:
      return Math.round(n)
  }
}

export function formatClock(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  return h
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`
}
