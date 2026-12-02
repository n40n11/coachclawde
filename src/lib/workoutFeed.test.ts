import { expect, it } from 'vitest'
import { buildQuickLog } from './quickLog'
import { workoutPostDetails } from './workoutFeed'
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
