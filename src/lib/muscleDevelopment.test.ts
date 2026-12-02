import { describe, expect, it } from 'vitest'
import { epley, exerciseStrength, morphTarget, muscleDevelopment, strengthPoints } from './muscleDevelopment'
import { fromWeight } from './units'
import { DAY, T0, lifted, sets } from './muscleTestData.testdata'
import type { LoggedSession } from '../types'

const BODY = 80

function benchWeeks(weights: number[], start = T0, gapDays = 7, reps = 5): LoggedSession[] {
  return weights.map((kg, i) => lifted(`s${i}`, start + i * gapDays * DAY, [['Barbell Bench Press', sets(3, kg, reps)]]))
}

describe('strength engine', () => {
  it('estimates a one-rep max with Epley, and takes a single as it was lifted', () => {
    expect(epley(100, 5)).toBeCloseTo(116.667, 2)
    expect(epley(100, 1)).toBe(100)
  })

  it('keeps one best estimate per session from completed working sets of 1 to 10 reps', () => {
    const s = lifted('a', T0, [['Barbell Bench Press', [[100, 5], [110, 12], [90, 8], { skipped: true }, [undefined, 5]]]])
    const points = strengthPoints([s], BODY).get('bench-press')!.points
    expect(points).toHaveLength(1)
    expect(points[0].e1rm).toBeCloseTo(epley(100, 5))
  })

  it('adds body weight for bodyweight exercises and leaves out lifts without a usable load', () => {
    const s = lifted('a', T0, [
      ['Pull-Up', [[undefined, 5], [10, 3]]],
      ['Plank', [{ seconds: 60 }]],
      ['Barbell Squat', [[undefined, 5]]],
    ])
    const points = strengthPoints([s], BODY)
    expect(points.get('pull-up')!.points[0].e1rm).toBeCloseTo(Math.max(epley(80, 5), epley(90, 3)))
    expect(points.has('plank')).toBe(false)
    expect(points.has('back-squat')).toBe(false)
    expect(strengthPoints([s], 0).has('pull-up')).toBe(false)
  })

  it('uses the median of the last five sessions in six weeks as current strength, not the all-time best', () => {
    const old = lifted('old', T0 - 70 * DAY, [['Barbell Bench Press', [[150, 1]]]])
    const recent = benchWeeks([100, 100, 102.5, 100, 105, 100], T0)
    const est = exerciseStrength(strengthPoints([old, ...recent], BODY).get('bench-press')!.points)
    expect(est.current).toBeCloseTo(epley(100, 5) + 0, 0)
    expect(est.current).toBeLessThan(150)
  })

  it('sets the baseline from the median of the first three sessions and marks fewer as provisional', () => {
    const est = exerciseStrength(strengthPoints(benchWeeks([60, 70, 65, 90, 95]), BODY).get('bench-press')!.points)
    expect(est.baseline).toBeCloseTo(epley(65, 5))
    expect(est.provisional).toBe(false)
    const early = exerciseStrength(strengthPoints(benchWeeks([60, 70]), BODY).get('bench-press')!.points)
    expect(early.provisional).toBe(true)
  })

  it('maps development to a conservative morph around the 0.35 baseline', () => {
    expect(morphTarget(1)).toBeCloseTo(0.35)
    expect(morphTarget(Math.E)).toBeCloseTo(0.7)
    expect(morphTarget(0.01)).toBe(0)
    expect(morphTarget(100)).toBe(1)
  })

  it('shows neutral geometry with no baseline', () => {
    const d = muscleDevelopment([], BODY, T0)
    expect(d.pectoralis_lower.index).toBeNull()
    expect(d.pectoralis_lower.morph).toBe(0.35)
  })

  it('grows the trained muscles when strength goes up, smoothing each update', () => {
    const sessions = benchWeeks([60, 60, 60, 65, 70, 75, 80, 85])
    const d = muscleDevelopment(sessions, BODY, T0 + 60 * DAY)
    expect(d.pectoralis_lower.index!).toBeGreaterThan(1.2)
    expect(d.pectoralis_lower.morph).toBeGreaterThan(0.35)
    expect(d.pectoralis_lower.morph).toBeLessThan(d.pectoralis_lower.target)
    expect(d.quadriceps.index).toBeNull()
  })

  it('applies one smoothing step per qualifying session', () => {
    const one = muscleDevelopment(benchWeeks([60]), BODY, T0 + DAY).pectoralis_lower
    expect(one.morph).toBeCloseTo(0.35)
    expect(one.updates).toBe(1)
  })

  it('can shrink when logged strength falls', () => {
    const d = muscleDevelopment(benchWeeks([100, 100, 100, 90, 85, 80, 80, 80]), BODY, T0 + 60 * DAY)
    expect(d.pectoralis_lower.index!).toBeLessThan(1)
    expect(d.pectoralis_lower.morph).toBeLessThan(0.35)
  })

  it('keeps the same size through a long break and flags the estimate as stale', () => {
    const sessions = benchWeeks([60, 60, 60, 65, 70, 75])
    const soon = muscleDevelopment(sessions, BODY, T0 + 40 * DAY)
    const later = muscleDevelopment(sessions, BODY, T0 + 400 * DAY)
    expect(later.pectoralis_lower.morph).toBe(soon.pectoralis_lower.morph)
    expect(later.pectoralis_lower.index).toBe(soon.pectoralis_lower.index)
    expect(soon.pectoralis_lower.stale).toBe(false)
    expect(later.pectoralis_lower.stale).toBe(true)
  })

  it('gives identical results when recalculated with no new data', () => {
    const sessions = benchWeeks([60, 62.5, 65, 67.5, 70])
    const a = muscleDevelopment(sessions, BODY, T0 + 30 * DAY)
    const b = muscleDevelopment(sessions, BODY, T0 + 30 * DAY)
    expect(b).toEqual(a)
  })

  it('treats the same lifts entered in pounds and kilograms alike', () => {
    const kg = benchWeeks([100, 102.5, 105, 107.5])
    const lb = benchWeeks([220.5, 226, 231.5, 237].map((n) => fromWeight(n, 'lb')))
    const a = muscleDevelopment(kg, BODY, T0 + 30 * DAY).pectoralis_lower
    const b = muscleDevelopment(lb, BODY, T0 + 30 * DAY).pectoralis_lower
    expect(b.index!).toBeCloseTo(a.index!, 2)
    expect(b.morph).toBeCloseTo(a.morph, 3)
  })

  it('starts a fresh baseline from the reset date', () => {
    const sessions = benchWeeks([60, 60, 60, 80, 80, 80])
    const reset = new Date(T0 + 20 * DAY).toISOString()
    const d = muscleDevelopment(sessions, BODY, T0 + 50 * DAY, reset)
    expect(d.pectoralis_lower.index).toBeCloseTo(1)
  })

  it('never produces invalid numbers', () => {
    const odd = lifted('a', T0, [['Barbell Bench Press', [[0, 5], [Number.NaN, 3], [-10, 5]]], ['Push-Up', sets(3, undefined, 10)]])
    const d = muscleDevelopment([odd], Number.NaN, T0)
    for (const m of Object.values(d)) {
      expect(Number.isFinite(m.morph)).toBe(true)
      expect(Number.isFinite(m.target)).toBe(true)
      if (m.index != null) expect(Number.isFinite(m.index)).toBe(true)
    }
  })
})
