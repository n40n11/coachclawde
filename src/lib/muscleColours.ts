import { ANATOMY_COLOUR, DEVELOPMENT_COLOUR_STOPS, NO_DATA_COLOUR, RECOVERY_COLOUR_STOPS } from './coachingConfig'

export type DisplayMode = 'recovery' | 'development' | 'anatomy'

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function hex([r, g, b]: number[]): string {
  return `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`
}

export function mixHex(a: string, b: string, t: number): string {
  const [ca, cb] = [rgb(a), rgb(b)]
  return hex(ca.map((c, i) => c + (cb[i] - c) * t))
}

function ramp(stops: [number, string][], value: number): string {
  if (!(value > stops[0][0])) return stops[0][1]
  for (let i = 1; i < stops.length; i++) {
    const [x1, c1] = stops[i]
    if (value <= x1) {
      const [x0, c0] = stops[i - 1]
      return mixHex(c0, c1, (value - x0) / (x1 - x0))
    }
  }
  return stops[stops.length - 1][1]
}

export function recoveryColour(fatigue: number | null): string {
  return fatigue == null || !Number.isFinite(fatigue) ? NO_DATA_COLOUR : ramp(RECOVERY_COLOUR_STOPS, fatigue)
}

export function developmentColour(index: number | null): string {
  return index == null || !Number.isFinite(index) ? NO_DATA_COLOUR : ramp(DEVELOPMENT_COLOUR_STOPS, index)
}

export function muscleColour(
  mode: DisplayMode,
  s: { fatigueScore: number | null; developmentIndex: number | null },
): string {
  if (mode === 'anatomy') return ANATOMY_COLOUR
  return mode === 'development' ? developmentColour(s.developmentIndex) : recoveryColour(s.fatigueScore)
}

export function legendGradient(stops: [number, string][]): string {
  const [lo, hi] = [stops[0][0], stops[stops.length - 1][0]]
  return `linear-gradient(to right, ${stops.map(([x, c]) => `${c} ${Math.round(((x - lo) / (hi - lo)) * 100)}%`).join(', ')})`
}
