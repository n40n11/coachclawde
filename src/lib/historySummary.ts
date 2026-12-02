import type { LoggedExercise, LoggedSession, LoggedSet } from '../types'
import { isBetterSet, setReps } from './prComputations'

const WINDOW_DAYS = 14
const MAX_SESSIONS = 10
const MAX_EARLIER_LIFTS = 10
const NOTE_CHARS = 120
const REFLECTION_CHARS = 160
const DAY_MS = 24 * 60 * 60 * 1000

export function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat
}

export function describeSubstitute(sub: NonNullable<LoggedSession['substitute']>): string {
  const dist = sub.distanceMeters ? `, ${+(sub.distanceMeters / 1000).toFixed(2)} km` : ''
  return `${sub.minutes}′ ${sub.activity.toLowerCase()}${dist}`
}

export type PromptSet = { kg?: number; reps?: number; seconds?: number }

export interface PromptExercise {
  name: string
  target?: string
  sets?: PromptSet[]
  skippedSets?: number
}

export interface PromptSession {
  date: string
  title?: string
  planned?: string
  did?: string
  skipped?: boolean
  changedFromPlan?: boolean
  exercises?: PromptExercise[]
  rpe?: number
  feeling?: string
  pain?: string
  notes?: string
}

export interface PromptHistory {
  sessions: PromptSession[]
  earlierWorkingWeights?: Record<string, string>
  weekReflection?: { energy: string; summary?: string; nextWeekFocus?: string }
}

function when(s: LoggedSession): number {
  return new Date(s.completedAt || s.date).getTime()
}

function promptSet(set: LoggedSet): PromptSet {
  if (set.actualSeconds != null) return { seconds: set.actualSeconds }
  const reps = setReps(set)
  return set.weightKg != null ? { kg: set.weightKg, reps } : { reps }
}

function promptExercise(ex: LoggedExercise): PromptExercise {
  const done = ex.sets.filter((x) => x.completed)
  const targets = new Set(ex.sets.map((x) => x.targetReps))
  const [target] = targets
  const skipped = ex.sets.length - done.length
  return {
    name: ex.name,
    ...(targets.size === 1 && target ? { target } : {}),
    sets: done.map(promptSet),
    ...(skipped ? { skippedSets: skipped } : {}),
  }
}

function promptSession(s: LoggedSession): PromptSession {
  if (s.status === 'skipped') return { date: s.date, title: s.title, skipped: true }
  const head: PromptSession = s.substitute
    ? { date: s.date, ...(s.outcome === 'substituted' ? { planned: s.title } : {}), did: describeSubstitute(s.substitute) }
    : {
        date: s.date,
        title: s.title,
        ...(s.outcome === 'modified' ? { changedFromPlan: true } : {}),
        ...(s.loggedExercises?.length ? { exercises: s.loggedExercises.map(promptExercise) } : {}),
      }
  return {
    ...head,
    ...(s.rpe ? { rpe: s.rpe } : {}),
    ...(s.feelings ? { feeling: `${s.feelings}/5` } : {}),
    ...(s.painNotes?.trim() ? { pain: clip(s.painNotes, NOTE_CHARS) } : {}),
    ...(s.generalNotes?.trim() ? { notes: clip(s.generalNotes, NOTE_CHARS) } : {}),
  }
}

function earlierWorkingWeights(completed: LoggedSession[], recentNames: Set<string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const s of completed) {
    for (const ex of s.loggedExercises ?? []) {
      if (recentNames.has(ex.name) || ex.name in out) continue
      let top: { weightKg: number; reps: number } | null = null
      for (const set of ex.sets) {
        if (!set.completed || set.weightKg == null) continue
        const candidate = { weightKg: set.weightKg, reps: setReps(set) }
        if (isBetterSet(candidate, top)) top = candidate
      }
      if (top && Object.keys(out).length < MAX_EARLIER_LIFTS) out[ex.name] = `${top.weightKg}kg × ${top.reps} (${s.date})`
    }
  }
  return out
}

export function historyForPrompt(sessions: LoggedSession[], opts: { now?: Date } = {}): PromptHistory {
  const nowMs = (opts.now ?? new Date()).getTime()
  const cutoff = nowMs - WINDOW_DAYS * DAY_MS
  const logged = sessions.filter((s) => s.status === 'complete' || s.status === 'skipped')
  const recent = logged
    .filter((s) => when(s) >= cutoff && when(s) <= nowMs)
    .sort((a, b) => when(a) - when(b))
    .slice(-MAX_SESSIONS)
  const completed = logged.filter((s) => s.status === 'complete').sort((a, b) => when(b) - when(a))

  const recentNames = new Set(recent.flatMap((s) => (s.loggedExercises ?? []).map((e) => e.name)))
  const earlier = earlierWorkingWeights(completed.filter((s) => !recent.includes(s)), recentNames)

  const r = completed.find((s) => s.weekReflection && when(s) >= cutoff)?.weekReflection
  return {
    sessions: recent.map(promptSession),
    ...(Object.keys(earlier).length ? { earlierWorkingWeights: earlier } : {}),
    ...(r ? {
      weekReflection: {
        energy: `${r.energyLevel}/5`,
        ...(r.overallNotes.trim() ? { summary: clip(r.overallNotes, REFLECTION_CHARS) } : {}),
        ...(r.nextWeekFocus.trim() ? { nextWeekFocus: clip(r.nextWeekFocus, REFLECTION_CHARS) } : {}),
      },
    } : {}),
  }
}
