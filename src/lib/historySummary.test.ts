import { describe, expect, it } from 'vitest'
import { historyForPrompt, clip } from './historySummary'
import type { LoggedExercise, LoggedSession, LoggedSet } from '../types'

const NOW = new Date('2026-10-01T12:00:00')

function session(overrides: Partial<LoggedSession>): LoggedSession {
  return {
    id: overrides.id ?? Math.random().toString(36).slice(2),
    plannedSessionId: 'p',
    weekPlanId: 'w',
    date: '2026-09-29',
    type: 'weights',
    title: 'Upper body',
    focus: 'Chest, back',
    startedAt: '2026-09-29T08:00:00',
    completedAt: '2026-09-29T09:00:00',
    status: 'complete',
    ...overrides,
  }
}

function set(i: number, patch: Partial<LoggedSet>): LoggedSet {
  return { setIndex: i, targetReps: '8-10', completed: true, skipped: false, ...patch }
}

function bench(sets: Partial<LoggedSet>[]): LoggedExercise {
  return { plannedExerciseId: 'e1', name: 'Barbell Bench Press', sets: sets.map((s, i) => set(i, s)) }
}

describe('historyForPrompt', () => {
  it('has no sessions when nothing has been logged', () => {
    expect(historyForPrompt([], { now: NOW })).toEqual({ sessions: [] })
  })

  it('gives every completed set of each exercise by name, with the target reps', () => {
    const h = historyForPrompt([session({
      rpe: 8,
      feelings: 4,
      loggedExercises: [
        bench([{ weightKg: 60, actualReps: 10 }, { weightKg: 60, actualReps: 9 }, { weightKg: 60, actualReps: 7 }, { completed: false, skipped: true }]),
        { plannedExerciseId: 'e2', name: 'Plank', sets: [set(0, { targetReps: '', actualSeconds: 45 })] },
      ],
    })], { now: NOW })
    expect(h.sessions).toEqual([{
      date: '2026-09-29',
      title: 'Upper body',
      exercises: [
        { name: 'Barbell Bench Press', target: '8-10', sets: [{ kg: 60, reps: 10 }, { kg: 60, reps: 9 }, { kg: 60, reps: 7 }], skippedSets: 1 },
        { name: 'Plank', sets: [{ seconds: 45 }] },
      ],
      rpe: 8,
      feeling: '4/5',
    }])
  })

  it('lists the last two weeks oldest first, capped', () => {
    const sessions = Array.from({ length: 16 }, (_, i) => {
      const day = String(14 + i).padStart(2, '0')
      return session({ id: `s${i}`, date: `2026-09-${day}`, completedAt: `2026-09-${day}T09:00:00` })
    })
    const dates = historyForPrompt(sessions, { now: NOW }).sessions.map((s) => s.date)
    expect(dates.length).toBeLessThanOrEqual(10)
    expect(dates).toEqual([...dates].sort())
    expect(dates.at(-1)).toBe('2026-09-29')
    expect(dates[0] >= '2026-09-17').toBe(true)
  })

  it('keeps the working weight of a lift not done in the last two weeks', () => {
    const h = historyForPrompt([
      session({ date: '2026-09-01', completedAt: '2026-09-01T09:00:00', loggedExercises: [
        { plannedExerciseId: 'd', name: 'Deadlift', sets: [set(0, { weightKg: 100, actualReps: 5 }), set(1, { weightKg: 90, actualReps: 8 })] },
      ] }),
      session({ loggedExercises: [bench([{ weightKg: 60, actualReps: 10 }])] }),
    ], { now: NOW })
    expect(h.earlierWorkingWeights).toEqual({ Deadlift: '100kg × 5 (2026-09-01)' })
  })

  it('shows skipped sessions and what was done instead', () => {
    const h = historyForPrompt([
      session({ date: '2026-09-25', status: 'skipped', completedAt: undefined }),
      session({ outcome: 'substituted', substitute: { activity: 'Bike', minutes: 45, distanceMeters: 17500 }, rpe: 6 }),
    ], { now: NOW })
    expect(h.sessions).toEqual([
      { date: '2026-09-25', title: 'Upper body', skipped: true },
      { date: '2026-09-29', planned: 'Upper body', did: '45′ bike, 17.5 km', rpe: 6 },
    ])
  })

  it('clips pain and general notes', () => {
    const [s] = historyForPrompt([session({ painNotes: 'knee ached', generalNotes: 'x'.repeat(400) })], { now: NOW }).sessions
    expect(s.pain).toBe('knee ached')
    expect(String(s.notes).length).toBeLessThanOrEqual(120)
  })

  it('includes the latest week reflection from the last two weeks', () => {
    const s = session({ weekReflection: { energyLevel: 2, overallNotes: 'Busy week', nextWeekFocus: 'Shorter sessions' } })
    expect(historyForPrompt([s], { now: NOW }).weekReflection).toEqual({ energy: '2/5', summary: 'Busy week', nextWeekFocus: 'Shorter sessions' })
    const old = session({ date: '2026-09-01', completedAt: '2026-09-01T09:00:00', weekReflection: s.weekReflection })
    expect(historyForPrompt([old], { now: NOW }).weekReflection).toBeUndefined()
  })
})

describe('clip', () => {
  it('flattens whitespace and adds an ellipsis', () => {
    expect(clip('a\n\n b', 10)).toBe('a b')
    expect(clip('abcdefghijk', 5)).toBe('abcd…')
  })
})
