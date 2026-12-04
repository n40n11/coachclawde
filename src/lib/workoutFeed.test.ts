import { expect, it } from 'vitest'
import { buildQuickLog } from './quickLog'
import { buildWorkoutPost, formatSharedSet, workoutPostDetails } from './workoutFeed'
import type { LoggedSession } from '../types'
import type { PlannedSession } from '../types'

it('posts the activity performed and its logged duration when it replaced a planned workout', () => {
  const planned: PlannedSession = {
    id: 'upper',
    date: '2026-11-23',
    dayOfWeek: 'Mon',
    type: 'weights',
    title: 'Upper A',
    focus: 'Upper body',
    estimatedMinutes: 45,
    intensity: 'moderate',
    warmup: 'Warm up',
  }
  const log = buildQuickLog({ activity: 'Bike', minutes: 53, date: planned.date }, { planned })
  expect(workoutPostDetails(log)).toEqual({ title: 'Bike', durationSeconds: 3180 })
})

it('records whether the post shows each set’s weights and times', () => {
  const session = { id: 'w', title: 'Upper', startedAt: '2026-11-01T10:00:00Z', completedAt: '2026-11-01T11:00:00Z' } as LoggedSession
  expect(buildWorkoutPost('Alex', session, '', true).showDetails).toBe(true)
  expect(buildWorkoutPost('Alex', session, '', false).showDetails).toBe(false)
})

it('describes a shared set by its weight and reps, reps alone, or its time', () => {
  expect(formatSharedSet({ weight_kg: 60, reps: 8 }, 'kg')).toBe('60 kg × 8')
  expect(formatSharedSet({ weight_kg: 60, reps: 8 }, 'lb')).toBe('132.3 lb × 8')
  expect(formatSharedSet({ reps: 12 }, 'kg')).toBe('12 reps')
  expect(formatSharedSet({ reps: 1 }, 'kg')).toBe('1 rep')
  expect(formatSharedSet({ seconds: 45 }, 'kg')).toBe('45s')
  expect(formatSharedSet({ seconds: 90 }, 'kg')).toBe('1:30')
  expect(formatSharedSet({ weight_kg: 24, seconds: 40 }, 'kg')).toBe('24 kg · 40s')
  expect(formatSharedSet({}, 'kg')).toBe('Done')
})
