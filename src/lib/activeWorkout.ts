import type { LoggedExercise, LoggedSession, LoggedSet, PlannedExercise, PlannedSession, SetClock, TimerState } from '../types'
import { blockIndices, promoteWithBlock, supersetBlocks, supersetTransition } from './superset'


export interface WorkoutContext {
  planned: PlannedSession
  log: LoggedSession | null
  setClock: SetClock | null
  timer: TimerState
  now: number
}

export type WorkoutEvent =
  | { kind: 'start'; id: string; weekPlanId: string }
  | { kind: 'edit'; exerciseIdx: number; setIndex: number; updates: Partial<LoggedSet> }
  | { kind: 'tick'; exerciseIdx: number; setIndex: number; payload?: Partial<LoggedSet> }
  | { kind: 'untick'; exerciseIdx: number; setIndex: number }
  | { kind: 'confirm'; exerciseIdx: number; setIndex: number }
  | { kind: 'finish'; updates: Partial<LoggedSession>; finishedAt: string }
  | { kind: 'delete' }

export interface WorkoutResult {
  log: LoggedSession | null
  rest?: { seconds: number; label: string; nextExerciseId?: string } | 'skip' | 'cancel'
  clock?: 'start' | 'stop'
  activeExerciseId?: string
}

export function plannedExerciseOf(planned: PlannedSession, le: LoggedExercise, i: number): PlannedExercise | undefined {
  return planned.exercises?.find((e) => e.id === le.plannedExerciseId)
    ?? planned.exercises?.find((e) => e.name === le.name)
    ?? planned.exercises?.[i]
}

function withSet(list: LoggedExercise[], exerciseId: string, setIndex: number, updates: Partial<LoggedSet>): LoggedExercise[] {
  return list.map((ex) =>
    ex.plannedExerciseId !== exerciseId ? ex : { ...ex, sets: ex.sets.map((s, j) => (j === setIndex ? { ...s, ...updates } : s)) }
  )
}

const ownClock = (ctx: WorkoutContext) => ctx.setClock?.sessionId === ctx.planned.id

function startLog(planned: PlannedSession, id: string, weekPlanId: string, now: number): LoggedSession {
  return {
    id,
    plannedSessionId: planned.id,
    weekPlanId,
    date: planned.date,
    type: planned.type,
    title: planned.title,
    focus: planned.focus,
    startedAt: new Date(now).toISOString(),
    status: 'in-progress',
    loggedExercises: planned.exercises?.map((ex) => ({
      plannedExerciseId: ex.id,
      name: ex.name,
      sets: ex.sets.map((set, i) => ({ setIndex: i, targetReps: set.reps, completed: false, skipped: false })),
    })),
  }
}

function tick(ctx: WorkoutContext, log: LoggedSession, exerciseIdx: number, setIndex: number, payload?: Partial<LoggedSet>): WorkoutResult {
  const list = log.loggedExercises ?? []
  const done = list[exerciseIdx]
  if (!done) return { log }
  const exerciseId = done.plannedExerciseId

  let workSeconds: number | undefined
  let clock: WorkoutResult['clock']
  if (ownClock(ctx)) {
    const s = Math.round((ctx.now - ctx.setClock!.startedAt) / 1000)
    if (s >= 2) workSeconds = s
    clock = 'stop'
  }

  const blocks = supersetBlocks(ctx.planned.exercises ?? [])
  const next = withSet(promoteWithBlock(list, exerciseIdx, blocks), exerciseId, setIndex, {
    completed: true, ...(workSeconds ? { workSeconds } : {}), ...payload,
  })
  const result: WorkoutResult = { log: { ...log, loggedExercises: next }, activeExerciseId: exerciseId, clock }

  if (log.status === 'complete') return result
  const restOf = (ex: LoggedExercise, i: number) => plannedExerciseOf(ctx.planned, ex, i)?.sets[setIndex]?.restSeconds
  const restSeconds = restOf(done, exerciseIdx) ?? 90
  const at = next.findIndex((e) => e.plannedExerciseId === exerciseId)
  const block = blockIndices(blocks, next, at)
  let blockDone = false
  if (block.length > 1) {
    const t = supersetTransition(block, next, at, setIndex)
    if (t.kind === 'next-in-round') return { ...result, activeExerciseId: next[t.nextIdx].plannedExerciseId, clock: 'start' }
    if (t.kind === 'round-rest') {
      const upNext = next[t.nextIdx]
      const last = block[block.length - 1]
      const roundRest = restOf(next[last], last) ?? restSeconds
      if (roundRest <= 0) return { ...result, activeExerciseId: upNext.plannedExerciseId, clock: 'start' }
      return {
        ...result,
        activeExerciseId: upNext.plannedExerciseId,
        rest: { seconds: roundRest, label: `Round ${t.round} of ${t.rounds} · Up next: ${upNext.name}`, nextExerciseId: upNext.plannedExerciseId },
      }
    }
    blockDone = true
  }
  if (restSeconds <= 0) return { ...result, clock: 'start' }

  const isLastSet = blockDone || setIndex === done.sets.length - 1
  const upNext = next.slice(at + 1).find((e) => e.sets.some((s) => !s.completed && !s.skipped))
  const label = isLastSet
    ? upNext ? `Up next: ${upNext.name}` : 'Last set — finish up'
    : `Up next: ${done.name} · set ${setIndex + 2}`
  return { ...result, rest: { seconds: restSeconds, label, nextExerciseId: isLastSet ? upNext?.plannedExerciseId : exerciseId } }
}

export function workoutStep(ctx: WorkoutContext, event: WorkoutEvent): WorkoutResult {
  const { log } = ctx
  if (event.kind === 'start') return { log: startLog(ctx.planned, event.id, event.weekPlanId, ctx.now) }
  if (!log) return { log: null }
  const list = log.loggedExercises ?? []
  const setAt = (exerciseIdx: number, setIndex: number, updates: Partial<LoggedSet>): LoggedSession =>
    list[exerciseIdx] ? { ...log, loggedExercises: withSet(list, list[exerciseIdx].plannedExerciseId, setIndex, updates) } : log

  switch (event.kind) {
    case 'edit':
      return { log: setAt(event.exerciseIdx, event.setIndex, event.updates) }
    case 'tick':
      return tick(ctx, log, event.exerciseIdx, event.setIndex, event.payload)
    case 'untick':
      return { log: setAt(event.exerciseIdx, event.setIndex, { completed: false, actualSeconds: undefined }) }
    case 'confirm':
      return { log: setAt(event.exerciseIdx, event.setIndex, { unconfirmed: undefined }) }
    case 'finish': {
      const confirmed = log.loggedExercises?.map((ex) => ({
        ...ex,
        sets: ex.sets.map((set) => (set.unconfirmed ? { ...set, unconfirmed: undefined } : set)),
      }))
      return {
        log: { ...log, ...event.updates, completedAt: event.finishedAt, ...(confirmed ? { loggedExercises: confirmed } : {}) },
        rest: ctx.timer.sessionId === ctx.planned.id ? 'cancel' : undefined,
        clock: ownClock(ctx) ? 'stop' : undefined,
      }
    }
    case 'delete':
      return {
        log: null,
        rest: ctx.timer.sessionId === ctx.planned.id ? 'cancel' : undefined,
        clock: ownClock(ctx) ? 'stop' : undefined,
      }
  }
}

export interface WorkoutLogStore {
  current: () => LoggedSession | null
  add: (log: LoggedSession) => void
  save: (log: LoggedSession) => void
}

export function dispatchWorkout(store: WorkoutLogStore, ctx: Omit<WorkoutContext, 'log'>, event: WorkoutEvent): WorkoutResult {
  const r = workoutStep({ ...ctx, log: store.current() }, event)
  if (r.log && event.kind === 'start') store.add(r.log)
  else if (r.log && event.kind !== 'delete') store.save(r.log)
  return r
}
