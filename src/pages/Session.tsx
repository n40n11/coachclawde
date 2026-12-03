import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAppStore } from '../store/useAppStore'
import { useAuth } from '../auth/AuthProvider'
import { buildWorkoutPost, companionNames } from '../lib/workoutFeed'
import { track } from '../lib/track'
import { WorkoutSheet } from '../components/session/WorkoutSheet'
import { ConfirmDialog } from '../components/shared/ConfirmDialog'
import { Badge } from '../components/shared/Badge'
import { Button } from '../components/shared/Button'
import { ExerciseTile } from '../components/session/ExerciseTile'
import { ReorderList } from '../components/session/ReorderList'
import { RestTimerOverlay } from '../components/session/RestTimer'
import { afterPopstate, scrollBehavior, withViewTransition } from '../lib/viewTransition'
import { WorkoutComplete, type SessionCompleteData } from '../components/session/WorkoutComplete'
import { QuickLogSheet } from '../components/session/QuickLogSheet'
import { useWakeLock } from '../hooks/useWakeLock'
import { buildQuickLog, type QuickLogInput } from '../lib/quickLog'
import { describeSubstitute } from '../lib/historySummary'
import { formatSessionDate } from '../lib/dateUtils'
import { RoutineCard } from '../components/session/RoutineCard'
import { useRestTimer } from '../hooks/useRestTimer'
import { formatDuration, formatRestTime } from '../lib/dateUtils'
import { warmExerciseDb } from '../lib/exerciseGuide'
import { nextOpenSet, reorderByIds } from '../lib/exerciseOrder'
import { asksForWeight, autoFinishTarget, graceOver } from '../lib/autoFinish'
import { displayGroups, supersetBlocks, supersetPosition } from '../lib/superset'
import { SetRow } from '../components/session/SetRow'
import { summarizeWorkout, type WorkoutSummary } from '../lib/workoutSummary'
import type { Intensity, LoggedExercise, LoggedSession, LoggedSet, PlannedExercise, PlannedSession } from '../types'
import { Dumbbell, Waves, Clock, CheckCircle2, AlertTriangle, Shuffle, ArrowUpDown, Check, Eye, EyeOff, RotateCcw, Info, CircleQuestionMark } from 'lucide-react'
import { nanoid } from '../lib/nanoid'
import { useSettingsStore, useUnits } from '../store/useSettingsStore'
import { localize, toWeight, type Units } from '../lib/units'
import { MovementGuide } from '../components/session/MovementGuide'
import { logForSession } from '../lib/weekStatus'
import { dispatchWorkout, plannedExerciseOf, type WorkoutEvent, type WorkoutResult } from '../lib/activeWorkout'
import { enrichSessionLoads, weightPredictions } from '../lib/loadEnrichment'

const currentTime = () => Date.now()

function usePlannedSession(sessionId: string | undefined): PlannedSession | undefined {
  const { weekPlans } = useAppStore()
  return useMemo(
    () => weekPlans.flatMap((p) => p.sessions).find((s) => s.id === sessionId),
    [weekPlans, sessionId]
  )
}

export function Session() {
  const { user } = useAuth()
  const { id, exerciseId: revealId } = useParams<{ id: string; exerciseId?: string }>()
  const navigate = useNavigate()
  const planned = usePlannedSession(id)

  const goBack = () => withViewTransition(() =>
    ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0
      ? afterPopstate(() => navigate(-1))
      : navigate('/workout', { replace: true }))
  const {
    weekPlans, loggedSessions, addLoggedSession, updateLoggedSession, removeLoggedSession, setActiveSession,
    setClock, startSetClock,
  } = useAppStore()
  const { startTimer, skipTimer, cancelTimer, isActive: resting, label: restLabel } = useRestTimer()
  const restEndsAt = useAppStore((s) => s.timer.endTime)
  const units = useUnits()
  const [activeExerciseId, setActiveExerciseId] = useState<string | null>(null)
  const [reordering, setReordering] = useState(false)
  const [summary, setSummary] = useState<WorkoutSummary | null>(null)
  const [showQuickLog, setShowQuickLog] = useState(false)
  const [guide, setGuide] = useState<PlannedExercise>()
  const [peeking, setPeeking] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)

  const weekPlan = weekPlans.find((p) => p.sessions.some((s) => s.id === id))
  const existingLog = weekPlan && id
    ? logForSession(weekPlan, id, loggedSessions)
    : loggedSessions.find((ls) => ls.plannedSessionId === id)
  const loggedSession = existingLog ?? null
  const profile = useAppStore((s) => s.profile)
  const enriched = useMemo(
    () => planned && enrichSessionLoads(planned, { logs: loggedSessions, currentLog: loggedSession, profile, now: new Date(), unit: units.weight }),
    [planned, loggedSessions, loggedSession, profile, units.weight],
  )
  const shown = enriched?.session

  const [restOver, setRestOver] = useState('')
  const lastRest = useRef<{ endsAt: number; label: string } | null>(null)
  useEffect(() => {
    if (resting && restEndsAt) {
      lastRest.current = { endsAt: restEndsAt, label: restLabel }
      return
    }
    const ended = lastRest.current
    lastRest.current = null
    if (ended && Date.now() >= ended.endsAt - 1000) setRestOver(`Rest over. ${ended.label}`)
  }, [resting, restEndsAt, restLabel])

  useWakeLock(!!loggedSession && loggedSession.status !== 'complete')

  useEffect(() => {
    if (id) setActiveSession(id)
    return () => setActiveSession(null)
  }, [id, setActiveSession])

  useEffect(() => () => {
    if (useAppStore.getState().timer.isActive) useSettingsStore.getState().setRestTimerMinimised(true)
  }, [])

  useEffect(() => {
    if (planned?.type !== 'cardio') warmExerciseDb()
  }, [planned?.type])

  const [reveal, setReveal] = useState<{ target: string; n: number }>({ target: '', n: 0 })
  const [seenReveal, setSeenReveal] = useState<string | undefined>(undefined)
  if (revealId !== seenReveal) {
    setSeenReveal(revealId)
    if (revealId) {
      setActiveExerciseId(revealId)
      setReveal((r) => ({ target: revealId, n: r.n + 1 }))
    }
  }
  useEffect(() => {
    if (!reveal.n) return
    const frame = requestAnimationFrame(() => {
      document.querySelector(`[data-exercise="${CSS.escape(reveal.target)}"]`)
        ?.scrollIntoView({ block: 'start', behavior: scrollBehavior() })
    })
    return () => cancelAnimationFrame(frame)
  }, [reveal])
  useEffect(() => {
    if (revealId && id) navigate(`/session/${id}`, { replace: true })
  }, [revealId, id, navigate])

  if (!planned && existingLog?.substitute) {
    return <LoggedActivityView log={existingLog} onBack={goBack} />
  }

  if (!planned) {
    return (
      <WorkoutSheet title="Session not found" onClose={goBack}>
        <div className="flex-1 flex flex-col items-center justify-center gap-4 px-4 pb-edge">
          <AlertTriangle size={40} className="text-[#858585]" aria-hidden />
          <p className="text-[#949494] text-center">It may belong to a different week's plan.</p>
          <Button variant="secondary" onClick={() => navigate('/workout', { replace: true })}>Back to workout</Button>
        </div>
      </WorkoutSheet>
    )
  }

  function plannedOf(le: LoggedExercise, i: number) {
    return plannedExerciseOf(shown ?? planned!, le, i)
  }

  function currentLog(): LoggedSession | null {
    const st = useAppStore.getState()
    const plan = st.weekPlans.find((p) => p.sessions.some((s) => s.id === id))
    return (plan && id ? logForSession(plan, id, st.loggedSessions) : st.loggedSessions.find((ls) => ls.plannedSessionId === id)) ?? null
  }

  function run(event: WorkoutEvent): WorkoutResult {
    const st = useAppStore.getState()
    const store = { current: currentLog, add: addLoggedSession, save: (l: LoggedSession) => updateLoggedSession(l.id, l) }
    const r = dispatchWorkout(store, { planned: planned!, setClock: st.setClock, timer: st.timer, now: currentTime() }, event)
    if (r.clock === 'stop') startSetClock(null)
    if (r.rest === 'skip') skipTimer()
    else if (r.rest === 'cancel') cancelTimer(planned!.id)
    else if (r.rest) startTimer(r.rest.seconds, r.rest.label, planned!.id, r.rest.nextExerciseId)
    if (r.clock === 'start') startSetClock(planned!.id)
    if (r.activeExerciseId) setActiveExerciseId(r.activeExerciseId)
    return r
  }

  function runOnLog(event: WorkoutEvent) {
    if (!currentLog()) return
    run(event)
  }

  function startSession(): LoggedSession | null {
    return run({ kind: 'start', id: nanoid(), weekPlanId: weekPlan?.id ?? '' }).log
  }

  function updateExerciseSet(exerciseIdx: number, setIndex: number, updates: Partial<LoggedSet>) {
    runOnLog({ kind: 'edit', exerciseIdx, setIndex, updates })
  }
  function completeSet(exerciseIdx: number, setIndex: number, payload?: Partial<LoggedSet>) {
    const exerciseId = currentLog()?.loggedExercises?.[exerciseIdx]?.plannedExerciseId
    const predictions = exerciseId && planned ? weightPredictions(planned, enriched, exerciseId, setIndex) : {}
    runOnLog({ kind: 'tick', exerciseIdx, setIndex, payload: { ...predictions, ...payload } })
  }
  function confirmSet(exerciseIdx: number, setIndex: number) {
    runOnLog({ kind: 'confirm', exerciseIdx, setIndex })
  }
  function uncompleteSet(exerciseIdx: number, setIndex: number) {
    runOnLog({ kind: 'untick', exerciseIdx, setIndex })
  }

  function commitExercises(exercises: LoggedExercise[]) {
    const log = currentLog()
    if (log) updateLoggedSession(log.id, { loggedExercises: exercises })
  }

  function maybeAutoFinish(e: ReactPointerEvent) {
    const st = useAppStore.getState()
    const list = loggedSession?.loggedExercises
    if (!useSettingsStore.getState().autoSetTimer) return
    const clock = st.setClock
    if (clock?.sessionId !== planned!.id || st.timer.isActive || !list || isAlreadyComplete || reordering) return
    if (!graceOver(clock.startedAt, currentTime())) return
    const el = e.target as HTMLElement
    if (el.closest('[data-tick]')) return
    const exEl = el.closest<HTMLElement>('[data-exercise]')
    const setEl = el.closest<HTMLElement>('[data-set]')
    const touched = exEl ? list.findIndex((l) => l.plannedExerciseId === exEl.dataset.exercise) : -1
    const pick = autoFinishTarget(
      list,
      touched >= 0 ? { exerciseIdx: touched, setIndex: setEl ? Number(setEl.dataset.set) : undefined } : {},
      Math.max(0, list.findIndex((l) => l.plannedExerciseId === activeExerciseId)),
    )
    if (!pick) return
    const pickedPlan = plannedOf(list[pick.exerciseIdx], pick.exerciseIdx)
    const plannedSet = pickedPlan?.sets[pick.setIndex]
    if (plannedSet?.durationSeconds != null) return
    completeSet(pick.exerciseIdx, pick.setIndex, { unconfirmed: true })
    if (!pickedPlan || !asksForWeight(pickedPlan.name, plannedSet, list[pick.exerciseIdx].sets[pick.setIndex])) return
    if (el.closest('input, textarea, select, button, a')) return
    const field = document.querySelector<HTMLInputElement>(
      `[data-exercise="${CSS.escape(pickedPlan.id)}"] [data-set="${pick.setIndex}"] [data-weight]`,
    )
    if (!field) return
    e.preventDefault()
    field.focus({ preventScroll: true })
    field.select()
    field.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() })
  }

  function openComplete() {
    const log = currentLog()
    if (!log) return
    setSummary(summarizeWorkout(log, useAppStore.getState().loggedSessions, new Date()))
  }

  function handleSessionSave(data: SessionCompleteData) {
    const log = currentLog()
    if (!log) return
    if (log.status !== 'complete') track('workout_completed')
    const finishedAt = summary?.finishedAt ?? new Date().toISOString()
    const companions = data.companions.friends.length || data.companions.others ? data.companions : undefined
    const feedPost = data.postToFeed
      ? buildWorkoutPost(useAppStore.getState().profile.name, { ...log, completedAt: finishedAt }, data.comments)
      : undefined
    run({
      kind: 'finish',
      finishedAt,
      updates: {
        status: 'complete',
        exertion: data.exertion,
        generalNotes: data.comments || undefined,
        companions,
        feedPost,
        outcome: 'as-planned',
      },
    })
  }

  function deleteWorkout() {
    const log = currentLog()
    if (!log) return
    run({ kind: 'delete' })
    removeLoggedSession(log.id)
    setSummary(null)
    setReordering(false)
  }

  function stopSetTimer() {
    if (useAppStore.getState().setClock?.sessionId === planned!.id) startSetClock(null)
  }

  function finishAndLeave() {
    setSummary(null)
    navigate('/workout')
  }

  function handleQuickLog(input: QuickLogInput) {
    if (!planned) return
    const current = useAppStore.getState().loggedSessions.find((ls) => ls.plannedSessionId === planned.id)
    const log = buildQuickLog(input, { planned, weekPlanId: weekPlan?.id, existing: current })
    if (current) updateLoggedSession(current.id, log)
    else addLoggedSession(log)
    setShowQuickLog(false)
    stopSetTimer()
    navigate('/workout')
  }

  const isAlreadyComplete = existingLog?.status === 'complete'
  const legacyCardio = planned.type === 'cardio'
  const logged = loggedSession?.loggedExercises ?? []
  const totalExercises = logged.length || planned.exercises?.length || 0
  const completedExercises = logged.filter((ex) => ex.sets.every((s) => s.completed || s.skipped)).length
  const progressPercent = totalExercises > 0 ? Math.round((completedExercises / totalExercises) * 100) : 0
  const clockHere = setClock?.sessionId === planned.id && !resting ? setClock : null
  const activeIdx = Math.max(0, logged.findIndex((l) => l.plannedExerciseId === activeExerciseId))
  const inProgress = clockHere ? nextOpenSet(logged, activeIdx) : null
  const activeId = activeExerciseId ?? logged.find((e) => e.sets.some((s) => !s.completed && !s.skipped))?.plannedExerciseId

  return (
    <WorkoutSheet
      title={localize(planned.title, units)}
      subtitle={localize(planned.focus, units)}
      onClose={goBack}
      right={<Badge label={planned.intensity} variant={planned.intensity as Intensity} />}
      below={loggedSession && !legacyCardio && (
        <div className="h-1 shrink-0">
          <progress className="meter" value={progressPercent} max={100} aria-label="Workout progress" />
        </div>
      )}
    >
      <div
        className="flex-1 overflow-y-auto overscroll-contain pb-edge"
        style={{ scrollPaddingTop: '0.75rem', scrollPaddingBottom: 'calc(var(--tabbar-clearance) + var(--kb))' }}
        onPointerDownCapture={maybeAutoFinish}
      >
        <div className="px-4 py-4 flex items-center gap-4">
          <div className="flex items-center gap-1.5 text-xs text-[#949494]">
            <Clock size={13} aria-hidden />
            {formatDuration(planned.estimatedMinutes)}
          </div>
          {!!planned.exercises?.length && (
            <div className="flex items-center gap-1.5 text-xs text-[#949494]">
              <Dumbbell size={13} aria-hidden />
              {planned.exercises.length} exercises
            </div>
          )}
          {loggedSession && !legacyCardio && (
            <span className="ml-auto text-xs font-medium text-[#d97756]">
              {progressPercent}% done
            </span>
          )}
        </div>

        {!legacyCardio && (!!planned.warmup || !!planned.warmupExercises?.length) && (
          <div className="mx-4 mb-4">
            <RoutineCard title="Warmup" summary={planned.warmup} items={planned.warmupExercises} />
          </div>
        )}

        {legacyCardio && !isAlreadyComplete && (
          <div className="px-4 py-8 flex flex-col items-center gap-4 text-center">
            <div className="w-16 h-16 rounded-3xl bg-blue-500/15 flex items-center justify-center">
              <Waves size={28} className="text-blue-400" />
            </div>
            <div>
              <p className="text-lg font-bold text-[#f5f5f0]">Cardio session</p>
              <p className="text-sm text-[#949494] mt-1 max-w-xs">
                Coach Clawde is weights-first now, so cardio is logged by hand. Log what you did and it still counts towards your week.
              </p>
            </div>
            <Button onClick={() => setShowQuickLog(true)} size="lg">
              Log what you did
            </Button>
          </div>
        )}

        {!legacyCardio && !loggedSession && !isAlreadyComplete && (
          <div className="px-4 py-8 flex flex-col items-center gap-4">
            <div className="w-16 h-16 rounded-3xl bg-[#d97756]/15 flex items-center justify-center">
              <Dumbbell size={28} className="text-[#d97756]" />
            </div>
            <div className="text-center">
              <p className="text-lg font-bold text-[#f5f5f0]">Ready to train?</p>
              <p className="text-sm text-[#949494] mt-1">This will start logging your session.</p>
            </div>
            <Button onClick={startSession} size="lg">
              Start Session
            </Button>
            {!!planned.exercises?.length && (
              <Button variant="secondary" onClick={() => setPeeking((p) => !p)} aria-expanded={peeking} aria-controls="session-peek">
                {peeking ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
                {peeking ? 'Hide exercises' : 'Peek'}
              </Button>
            )}
            <DidSomethingElse onClick={() => setShowQuickLog(true)} />
          </div>
        )}

        {!legacyCardio && !loggedSession && !isAlreadyComplete && peeking && (
          <PeekList id="session-peek" planned={shown ?? planned} units={units} />
        )}

        {isAlreadyComplete && (
          <div className="mx-4 mb-4 flex items-center gap-3 bg-emerald-500/10 rounded-2xl px-4 py-3 border border-emerald-500/20">
            <CheckCircle2 size={18} className="text-emerald-400 shrink-0" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-emerald-400">Session complete</p>
              {existingLog?.companions && <p className="mt-0.5 wrap-anywhere text-xs text-[#a8a29e]">Worked out with {companionNames(existingLog.companions)}</p>}
              {existingLog?.generalNotes && <p className="mt-0.5 whitespace-pre-wrap wrap-anywhere text-sm text-[#a8a29e]">{existingLog.generalNotes}</p>}
              {existingLog?.feelings && <p className="text-xs text-[#949494] mt-0.5">Felt {['', 'terrible', 'poor', 'ok', 'good', 'great'][existingLog.feelings]}</p>}
              {existingLog?.substitute && <p className="text-xs text-[#a8a29e] mt-0.5">Did something else: {describeSubstitute(existingLog.substitute)}</p>}
            </div>
          </div>
        )}

        {!legacyCardio && logged.length > 0 && (
          <div className="px-4 flex flex-col gap-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs text-[#858585] uppercase tracking-widest font-medium">Exercises</h2>
              {logged.length > 1 && (
                <button
                  type="button"
                  onClick={() => setReordering((r) => !r)}
                  className={`relative hit-target flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium transition-colors ${
                    reordering ? 'bg-accent-fill text-white' : 'bg-[#1a1a1a] text-[#a8a29e] hover:text-[#f5f5f0]'
                  }`}
                >
                  {reordering ? <Check size={14} aria-hidden /> : <ArrowUpDown size={14} aria-hidden />}
                  {reordering ? 'Done' : 'Reorder'}
                </button>
              )}
            </div>

            {reordering ? (
              <ReorderList
                items={logged.map((le) => ({
                  id: le.plannedExerciseId,
                  label: le.name,
                  sub: `${le.sets.filter((s) => s.completed).length}/${le.sets.length} sets`,
                }))}
                onChange={(ids) => commitExercises(reorderByIds(logged, ids))}
              />
            ) : (
              displayGroups(supersetBlocks(planned.exercises ?? []), logged).map((group) => {
                const tiles = group.map((i, n) => {
                  const le = logged[i]
                  const ex = plannedOf(le, i)
                  if (!ex) return null
                  return (
                    <ExerciseTile
                      key={le.plannedExerciseId}
                      planned={ex}
                      logged={le}
                      onUpdateSet={(setIdx, updates) => updateExerciseSet(i, setIdx, updates)}
                      onSetComplete={(setIdx, payload) => completeSet(i, setIdx, payload)}
                      onSetUncomplete={(setIdx) => uncompleteSet(i, setIdx)}
                      isActive={le.plannedExerciseId === activeId}
                      revealNonce={reveal.target === le.plannedExerciseId ? reveal.n : undefined}
                      onActivate={() => setActiveExerciseId(le.plannedExerciseId)}
                      onSetConfirm={(setIdx) => confirmSet(i, setIdx)}
                      timedSet={inProgress?.exerciseIdx === i && clockHere ? { setIndex: inProgress.setIndex, startedAt: clockHere.startedAt } : undefined}
                      restNote={n < group.length - 1 ? 'then straight into the next' : undefined}
                    />
                  )
                })
                if (group.length === 1) return tiles[0]
                const pos = supersetPosition(group, logged)
                const upNext = pos.nextIdx != null ? logged[pos.nextIdx].name : null
                return (
                  <section
                    key={`superset-${logged[group[0]].plannedExerciseId}`}
                    aria-label={`Superset: ${group.map((i) => logged[i].name).join(', ')}`}
                    className="rounded-[2rem] border border-[#2a2a2a] bg-[#161616] p-4 space-y-3"
                  >
                    <p className="px-3 pt-1 flex items-baseline justify-between gap-3 text-xs">
                      <span className="font-medium uppercase tracking-widest text-[#d97756]">Superset</span>
                      <span className="min-w-0 truncate text-[#a8a29e] tabular-nums">
                        {upNext ? `Round ${pos.round} of ${pos.rounds} · Next: ${upNext}` : `${pos.rounds} rounds done`}
                      </span>
                    </p>
                    {Array.from({ length: pos.rounds }, (_, round) => group.map((i) => {
                      const exercise = plannedOf(logged[i], i)
                      const set = exercise?.sets[round]
                      if (!exercise || !set) return null
                      return (
                        <div key={exercise.id + '-' + round} data-exercise={exercise.id} className="@container rounded-2xl bg-[#101010] p-2">
                          <button type="button" onClick={() => setGuide(exercise)} className="px-2 py-2 text-left text-sm font-semibold">
                            {exercise.name}
                          </button>
                          <SetRow setIndex={round} plannedSet={set} loggedSet={logged[i].sets[round]}
                            onUpdate={(updates) => updateExerciseSet(i, round, updates)}
                            onComplete={(payload) => completeSet(i, round, payload)}
                            onUncomplete={() => uncompleteSet(i, round)} onConfirm={() => confirmSet(i, round)}
                            inProgressSince={inProgress?.exerciseIdx === i && inProgress.setIndex === round ? clockHere?.startedAt : undefined} />
                        </div>
                      )
                    }))}
                  </section>
                )
              })
            )}
          </div>
        )}

        {!legacyCardio && (!!planned.cooldown || !!planned.cooldownExercises?.length) && (loggedSession || peeking) && (
          <div className="mx-4 mt-4">
            <RoutineCard title="Cooldown" summary={planned.cooldown} items={planned.cooldownExercises} />
          </div>
        )}

        {!legacyCardio && loggedSession && !isAlreadyComplete && (
          <div className="px-4 mt-6 flex flex-col items-center gap-3">
            <Button onClick={openComplete} fullWidth size="lg">
              <CheckCircle2 size={18} aria-hidden />
              Complete Session
            </Button>
            <DidSomethingElse onClick={() => setShowQuickLog(true)} />
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="-mt-2 flex items-center gap-1.5 text-sm text-red-400 hover:text-red-300 py-2 px-3 rounded-xl"
            >
              <RotateCcw size={14} aria-hidden />
              Reset session
            </button>
          </div>
        )}

        <div aria-hidden className="h-(--dock-h,0px)" />
        <div aria-hidden className="h-(--kb)" />
      </div>

      {guide && <MovementGuide name={guide.name} notes={guide.coachNotes} onClose={() => setGuide(undefined)} />}
      <RestTimerOverlay />
      <p role="status" className="sr-only">{restOver}</p>

      {summary && (
        <WorkoutComplete
          summary={summary}
          initialExertion={loggedSession?.exertion}
          userId={user?.id}
          onSave={handleSessionSave}
          onFinish={finishAndLeave}
          onCancel={() => setSummary(null)}
          onDelete={deleteWorkout}
        />
      )}

      {showQuickLog && (
        <QuickLogSheet
          plannedTitle={planned.title}
          defaultMinutes={planned.estimatedMinutes || 45}
          onSave={handleQuickLog}
          onClose={() => setShowQuickLog(false)}
        />
      )}

      {confirmReset && (
        <ConfirmDialog
          icon={<RotateCcw size={18} aria-hidden />}
          title="Reset this session?"
          confirmLabel="Reset"
          danger
          onConfirm={() => { setConfirmReset(false); deleteWorkout() }}
          onCancel={() => setConfirmReset(false)}
        >
          Every set you’ve logged in {localize(planned.title, units)} is cleared, and the session goes back to not started.
        </ConfirmDialog>
      )}
    </WorkoutSheet>
  )
}

function PeekList({ id, planned, units }: { id: string; planned: PlannedSession; units: Units }) {
  const [guide, setGuide] = useState<PlannedExercise | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() })
  }, [])
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="px-4 flex flex-col gap-3 fade-in">
      <h2 ref={heading} id={`${id}-title`} className="px-1 text-xs text-[#858585] uppercase tracking-widest font-medium">Exercises</h2>
      {(planned.exercises ?? []).map((ex) => (
        <div key={ex.id} className="rounded-[2rem] border border-[#2a2a2a] bg-[#161616] px-4 py-3 [--nest-radius:2rem] [--nest-inset:1rem]">
          <div className="flex items-center gap-2">
            <h3 className="flex-1 min-w-0 font-semibold text-sm text-[#f5f5f0] leading-tight">{ex.name}</h3>
            <button
              type="button"
              onClick={() => setGuide(ex)}
              aria-label={`How to do ${ex.name}`}
              className="relative hit-target -mr-2 w-9 h-9 rounded-xl flex items-center justify-center text-[#949494] hover:text-[#d97756] hover:bg-[#d97756]/10 transition-colors shrink-0"
            >
              <CircleQuestionMark size={18} aria-hidden />
            </button>
          </div>
          {ex.coachNotes && (
            <div className="flex items-start gap-2 bg-[#d97756]/8 rounded-nested px-3 py-2.5 mt-2">
              <Info size={13} className="text-[#d97756] mt-0.5 shrink-0" aria-hidden />
              <p className="text-xs text-[#d97756]/90">{localize(ex.coachNotes, units)}</p>
            </div>
          )}
          <ol className="mt-2 flex flex-col gap-1">
            {ex.sets.map((set, i) => (
              <li key={i} className="flex items-baseline gap-3 text-xs">
                <span className="w-10 shrink-0 text-[#858585]">Set {i + 1}</span>
                <span className="flex-1 min-w-0 text-[#a8a29e] tabular-nums">
                  {[
                    set.durationSeconds != null ? `${set.durationSeconds}s hold` : `${set.reps} reps`,
                    set.durationSeconds == null && set.suggestedWeightKg ? `${toWeight(set.suggestedWeightKg, units.weight)} ${units.weight}` : null,
                    set.rpe ? `RPE ${set.rpe}` : null,
                  ].filter(Boolean).join(' · ')}
                </span>
                <span className="shrink-0 text-[#858585]">rest {formatRestTime(set.restSeconds)}</span>
              </li>
            ))}
          </ol>
        </div>
      ))}
      {guide && <MovementGuide name={guide.name} notes={guide.coachNotes} onClose={() => setGuide(null)} />}
    </section>
  )
}

function DidSomethingElse({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1.5 text-sm text-[#949494] hover:text-[#a8a29e] py-2 px-3 rounded-xl"
    >
      <Shuffle size={14} aria-hidden />
      Did something else?
    </button>
  )
}

function LoggedActivityView({ log, onBack }: { log: LoggedSession; onBack: () => void }) {
  return (
    <WorkoutSheet title={log.title} subtitle={formatSessionDate(log.date)} onClose={onBack}>
      <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-edge flex flex-col gap-3">
        <div className="flex items-center gap-3 bg-emerald-500/10 rounded-2xl px-4 py-3 border border-emerald-500/20">
          <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-emerald-400">Logged</p>
            <p className="text-xs text-[#a8a29e] mt-0.5">
              {describeSubstitute(log.substitute!)}{log.rpe ? ` · effort ${log.rpe}/10` : ''}
            </p>
          </div>
        </div>
        {log.generalNotes && <p className="text-sm text-[#a8a29e] px-1">{log.generalNotes}</p>}
      </div>
    </WorkoutSheet>
  )
}
