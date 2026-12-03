import { describe, expect, it } from 'vitest'
import { dispatchWorkout, workoutStep, type WorkoutContext, type WorkoutEvent, type WorkoutResult } from './activeWorkout'
import { IDLE_TIMER } from './restTimer'
import { blockIndices, displayGroups, supersetBlocks, supersetPosition } from './superset'
import type { LoggedSession, PlannedExercise, PlannedSession } from '../types'

const SS = 'Superset with the next exercise: go straight into it, then rest.'
const sets = (n: number, rest: number) => Array.from({ length: n }, () => ({ reps: '10', restSeconds: rest }))
const ex = (id: string, n: number, rest: number, coachNotes?: string): PlannedExercise => ({ id, name: id.toUpperCase(), sets: sets(n, rest), coachNotes })

function session(exercises: PlannedExercise[]): PlannedSession {
  return {
    id: 's1', date: '2026-12-07', dayOfWeek: 'Mon', type: 'weights', title: 'Upper', focus: 'Upper',
    estimatedMinutes: 45, intensity: 'moderate', warmup: '', exercises,
  } as PlannedSession
}

function run(planned: PlannedSession, ticks: [string, number][]): WorkoutResult[] {
  let log: LoggedSession | null = null
  const store = { current: () => log, add: (l: LoggedSession) => { log = l }, save: (l: LoggedSession) => { log = l } }
  const ctx: Omit<WorkoutContext, 'log'> = { planned, setClock: null, timer: IDLE_TIMER, now: 1_000_000 }
  dispatchWorkout(store, ctx, { kind: 'start', id: 'log1', weekPlanId: 'p1' })
  return ticks.map(([id, setIndex]) => {
    const exerciseIdx = log!.loggedExercises!.findIndex((e) => e.plannedExerciseId === id)
    const event: WorkoutEvent = { kind: 'tick', exerciseIdx, setIndex }
    return dispatchWorkout(store, ctx, event)
  })
}

const summary = (r: WorkoutResult) => ({
  active: r.activeExerciseId,
  rest: r.rest && typeof r.rest === 'object' ? r.rest.seconds : r.rest ?? 'none',
  next: r.rest && typeof r.rest === 'object' ? r.rest.nextExerciseId : undefined,
})

describe('superset blocks', () => {
  it('groups an exercise whose notes say "superset with the next exercise" with the one after it', () => {
    expect(supersetBlocks([ex('squat', 3, 180), ex('a', 3, 15, SS), ex('b', 3, 90), ex('c', 2, 60)])).toEqual([['squat'], ['a', 'b'], ['c']])
  })

  it('chains three or more exercises into one block', () => {
    expect(supersetBlocks([ex('a', 3, 0, SS), ex('b', 3, 0, SS), ex('c', 3, 120)])).toEqual([['a', 'b', 'c']])
  })

  it('keeps the block in plan order after the exercises are reordered', () => {
    const planned = session([ex('a', 2, 15, SS), ex('b', 2, 90)])
    const logged = [
      { plannedExerciseId: 'b', name: 'B', sets: [] },
      { plannedExerciseId: 'a', name: 'A', sets: [] },
    ]
    expect(blockIndices(supersetBlocks(planned.exercises!), logged, 0)).toEqual([1, 0])
  })

  it('draws a block as one group only while its exercises sit next to each other', () => {
    const blocks = [['squat'], ['a', 'b'], ['c']]
    const l = (...ids: string[]) => ids.map((id) => ({ plannedExerciseId: id, name: id, sets: [] }))
    expect(displayGroups(blocks, l('squat', 'a', 'b', 'c'))).toEqual([[0], [1, 2], [3]])
    expect(displayGroups(blocks, l('a', 'squat', 'b', 'c'))).toEqual([[0], [1], [2], [3]])
  })

  it('shows the round and the exercise up next', () => {
    const logged = [
      { plannedExerciseId: 'a', name: 'A', sets: [{ setIndex: 0, targetReps: '10', completed: true, skipped: false }, { setIndex: 1, targetReps: '10', completed: false, skipped: false }] },
      { plannedExerciseId: 'b', name: 'B', sets: [{ setIndex: 0, targetReps: '10', completed: true, skipped: false }, { setIndex: 1, targetReps: '10', completed: false, skipped: false }] },
    ]
    expect(supersetPosition([0, 1], logged)).toEqual({ round: 2, rounds: 2, nextIdx: 0 })
  })
})

describe('superset transitions', () => {
  it('runs three rounds of A and B: A goes straight to B, B starts the round rest, then back to A', () => {
    const planned = session([ex('a', 3, 15, SS), ex('b', 3, 90), ex('row', 2, 60)])
    const r = run(planned, [['a', 0], ['b', 0], ['a', 1], ['b', 1], ['a', 2], ['b', 2]])
    expect(r.map(summary)).toEqual([
      { active: 'b', rest: 'none', next: undefined },
      { active: 'a', rest: 90, next: 'a' },
      { active: 'b', rest: 'none', next: undefined },
      { active: 'a', rest: 90, next: 'a' },
      { active: 'b', rest: 'none', next: undefined },
      { active: 'b', rest: 90, next: 'row' },
    ])
    expect(r[0].clock).toBe('start')
    expect(r[1].rest).toMatchObject({ label: 'Round 2 of 3 · Up next: A' })
    expect(r[5].rest).toMatchObject({ label: 'Up next: ROW' })
  })

  it('runs a three-exercise group A → B → C with one rest per round', () => {
    const planned = session([ex('a', 2, 0, SS), ex('b', 2, 30, SS), ex('c', 2, 120)])
    const r = run(planned, [['a', 0], ['b', 0], ['c', 0], ['a', 1], ['b', 1], ['c', 1]])
    expect(r.map(summary)).toEqual([
      { active: 'b', rest: 'none', next: undefined },
      { active: 'c', rest: 'none', next: undefined },
      { active: 'a', rest: 120, next: 'a' },
      { active: 'b', rest: 'none', next: undefined },
      { active: 'c', rest: 'none', next: undefined },
      { active: 'c', rest: 120, next: undefined },
    ])
    expect(r[5].rest).toMatchObject({ label: 'Last set — finish up' })
  })

  it('goes straight to the next round when the round rest is zero', () => {
    const planned = session([ex('a', 2, 0, SS), ex('b', 2, 0)])
    const r = run(planned, [['a', 0], ['b', 0]])
    expect(r[1]).toMatchObject({ activeExerciseId: 'a', clock: 'start' })
    expect(r[1].rest).toBeUndefined()
  })

  it('after the last round, says the workout is finishing when nothing follows', () => {
    const planned = session([ex('a', 1, 15, SS), ex('b', 1, 60)])
    const r = run(planned, [['a', 0], ['b', 0]])
    expect(r[1].rest).toEqual({ seconds: 60, label: 'Last set — finish up', nextExerciseId: undefined })
  })

  it('skips a member that has fewer sets in the later rounds', () => {
    const planned = session([ex('a', 3, 15, SS), ex('b', 2, 90)])
    const r = run(planned, [['a', 0], ['b', 0], ['a', 1], ['b', 1], ['a', 2]])
    expect(r[4].rest).toMatchObject({ seconds: 15, label: 'Last set — finish up' })
  })

  it('starting a superset early moves the whole block up together', () => {
    const planned = session([ex('squat', 2, 180), ex('a', 2, 15, SS), ex('b', 2, 90)])
    const [r] = run(planned, [['a', 0]])
    expect(r.log!.loggedExercises!.map((e) => e.plannedExerciseId)).toEqual(['a', 'b', 'squat'])
    expect(r).toMatchObject({ activeExerciseId: 'b', clock: 'start' })
  })

  it('keeps ordinary exercises resting after every set', () => {
    const planned = session([ex('squat', 2, 180), ex('row', 1, 60)])
    const r = run(planned, [['squat', 0], ['squat', 1]])
    expect(r.map(summary)).toEqual([
      { active: 'squat', rest: 180, next: 'squat' },
      { active: 'squat', rest: 180, next: 'row' },
    ])
  })

  it('finishing the workout cancels its running rest so nothing reopens it', () => {
    const planned = session([ex('a', 1, 60)])
    const [started] = [workoutStep({ planned, log: null, setClock: null, timer: IDLE_TIMER, now: 1 }, { kind: 'start', id: 'l', weekPlanId: 'p' })]
    const r = workoutStep(
      { planned, log: started.log, setClock: null, timer: { ...IDLE_TIMER, isActive: true, sessionId: 's1', endTime: 5 }, now: 2 },
      { kind: 'finish', updates: { status: 'complete' }, finishedAt: '2026-12-07T10:00:00.000Z' },
    )
    expect(r.rest).toBe('cancel')
  })
})
