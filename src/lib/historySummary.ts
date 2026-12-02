import type { CardioType, LoggedSession, LoggedSet } from '../types'
import { computeWeightPRs, computeCardioPRs, isBetterSet, setReps } from './prComputations'
import { computeSplit, inferCardioType, parseDurationToSeconds } from './cardioUtils'
import { format, parseISO } from 'date-fns'


const RECENT_DAYS = 24
const MAX_RECENT_SESSIONS = 9
const MAX_EXERCISES_PER_LINE = 4
const MAX_WORKING_LIFTS = 14
const MAX_WEIGHT_PRS = 8
const MAX_CARDIO_PRS = 5
const NOTES_DAYS = 14
const MAX_NOTES = 6
const NOTE_CHARS = 120
const MAX_SWAPS = 5
const SWAP_DAYS = 28
const REFLECTION_DAYS = 14
const REFLECTION_CHARS = 160

export function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat
}

const DAY_MS = 24 * 60 * 60 * 1000

interface TopSet {
  weightKg: number
  reps: number
}

function topSet(sets: LoggedSet[]): TopSet | null {
  let best: TopSet | null = null
  for (const set of sets) {
    if (!set.completed || set.weightKg == null) continue
    const candidate = { weightKg: set.weightKg, reps: setReps(set) }
    if (isBetterSet(candidate, best)) best = candidate
  }
  return best
}

function fmtDate(dateStr: string): string {
  try {
    return format(parseISO(dateStr), 'EEE dd MMM')
  } catch {
    return dateStr
  }
}

function describeSession(s: LoggedSession): string {
  const date = fmtDate(s.date)
  const feel = [
    s.feelings ? `felt ${s.feelings}/5` : '',
    s.rpe ? `RPE ${s.rpe}` : '',
  ].filter(Boolean).join(', ')
  const feelTxt = feel ? ` (${feel})` : ''

  if (s.substitute) {
    const planned = s.outcome === 'substituted' && s.title ? `Planned: ${s.title} → ` : ''
    return `${date} — ${planned}Did: ${describeSubstitute(s.substitute)}${feelTxt}`
  }

  if (s.type === 'cardio') {
    const type: CardioType = s.cardioType ?? inferCardioType(`${s.title} ${s.focus}`)
    const pieces = (s.loggedIntervals ?? [])
      .filter((iv) => iv.completed)
      .map((iv) => {
        const meters = iv.actualDistanceMeters
        const seconds = iv.actualSeconds ?? (iv.actualTime ? parseDurationToSeconds(iv.actualTime) ?? undefined : undefined)
        const split = computeSplit(type, meters, seconds)
        const dist = meters ? `${(meters / 1000).toFixed(meters % 1000 === 0 ? 0 : 2)}km` : ''
        const time = iv.actualTime ? ` in ${iv.actualTime}` : ''
        const splitTxt = split ? ` (${split})` : ''
        return `${iv.label}${dist ? ` ${dist}` : ''}${time}${splitTxt}`.trim()
      })
      .slice(0, 3)
    const body = pieces.length ? pieces.join('; ') : s.focus
    return `${date} — ${s.title}${s.outcome === 'modified' ? ' (changed from plan)' : ''}: ${body}${feelTxt}`
  }

  const lifts = (s.loggedExercises ?? [])
    .map((ex) => ({ name: ex.name, top: topSet(ex.sets) }))
    .filter((x): x is { name: string; top: TopSet } => x.top != null)
    .sort((a, b) => b.top.weightKg - a.top.weightKg)
    .slice(0, MAX_EXERCISES_PER_LINE)
    .map((x) => `${x.name} ${x.top.weightKg}×${x.top.reps}`)
  const body = lifts.length ? lifts.join(', ') : s.focus
  return `${date} — ${s.title}${s.outcome === 'modified' ? ' (changed from plan)' : ''}: ${body}${feelTxt}`
}

export function describeSubstitute(sub: NonNullable<LoggedSession['substitute']>): string {
  const dist = sub.distanceMeters ? `, ${+(sub.distanceMeters / 1000).toFixed(2)} km` : ''
  return `${sub.minutes}′ ${sub.activity.toLowerCase()}${dist}`
}

function workingWeights(completed: LoggedSession[]): string[] {
  const seen = new Map<string, { top: TopSet; date: string }>()
  for (const s of completed) {
    for (const ex of s.loggedExercises ?? []) {
      if (seen.has(ex.name)) continue
      const top = topSet(ex.sets)
      if (top) seen.set(ex.name, { top, date: s.date })
    }
  }
  return [...seen.entries()]
    .slice(0, MAX_WORKING_LIFTS)
    .map(([name, { top }]) => `${name}: ${top.weightKg}kg × ${top.reps}`)
}

export interface HistoryOptions {
  now?: Date
}

export function summarizeHistory(sessions: LoggedSession[], opts: HistoryOptions = {}): string {
  const nowMs = (opts.now ?? new Date()).getTime()
  const completed = [...sessions]
    .filter((s) => s.status === 'complete')
    .sort((a, b) => new Date(b.completedAt || b.date).getTime() - new Date(a.completedAt || a.date).getTime())

  if (completed.length === 0) {
    return 'No logged sessions yet — this is the first planned week. Start conservatively and establish baselines.'
  }

  const cutoff = nowMs - RECENT_DAYS * DAY_MS
  const recent = completed
    .filter((s) => new Date(s.completedAt || s.date).getTime() >= cutoff)
    .slice(0, MAX_RECENT_SESSIONS)

  const sections: string[] = []

  sections.push(
    `**Recent sessions (last ~3 weeks, ${recent.length} of ${completed.length} total logged):**\n` +
      (recent.length
        ? recent.map((s) => `- ${describeSession(s)}`).join('\n')
        : '- (none in the last 3 weeks)')
  )

  const working = workingWeights(completed)
  if (working.length) {
    sections.push(
      '**Current working weights (latest top set per lift — progress from these):**\n' +
        working.map((w) => `- ${w}`).join('\n')
    )
  }

  const weightPRs = computeWeightPRs(completed).slice(0, MAX_WEIGHT_PRS)
  const cardioPRs = computeCardioPRs(completed).slice(0, MAX_CARDIO_PRS)
  const prLines = [
    ...weightPRs.map((p) => `- ${p.name}: ${p.weightKg}kg × ${p.reps}`),
    ...cardioPRs.map((p) => `- ${p.label}: ${p.time}`),
  ]
  if (prLines.length) {
    sections.push('**Personal bests:**\n' + prLines.join('\n'))
  }

  const notes = athleteNotes(completed, nowMs)
  if (notes.length) {
    sections.push("**Athlete's notes (last 2 weeks — take these into account):**\n" + notes.map((n) => `- ${n}`).join('\n'))
  }

  const swaps = completed
    .filter((s) => s.substitute && new Date(s.completedAt || s.date).getTime() >= nowMs - SWAP_DAYS * DAY_MS)
    .slice(0, MAX_SWAPS)
  if (swaps.length) {
    sections.push(
      '**Swaps & extra sessions (what was really done):**\n' +
        swaps.map((s) => `- ${fmtDate(s.date)}: ${s.outcome === 'substituted' ? `planned ${s.title}, did ` : ''}${describeSubstitute(s.substitute!)}`).join('\n')
    )
  }

  const reflection = latestReflection(completed, nowMs)
  if (reflection) sections.push(`**Latest week reflection:**\n- ${reflection}`)

  return sections.join('\n\n')
}

function athleteNotes(completed: LoggedSession[], nowMs: number): string[] {
  const out: string[] = []
  for (const s of completed) {
    if (new Date(s.completedAt || s.date).getTime() < nowMs - NOTES_DAYS * DAY_MS) break
    if (s.painNotes?.trim()) out.push(`${fmtDate(s.date)} ${s.title} — pain: ${clip(s.painNotes, NOTE_CHARS)}`)
    if (s.generalNotes?.trim()) out.push(`${fmtDate(s.date)} ${s.title}: ${clip(s.generalNotes, NOTE_CHARS)}`)
    if (out.length >= MAX_NOTES) break
  }
  return out.slice(0, MAX_NOTES)
}

function latestReflection(completed: LoggedSession[], nowMs: number): string | null {
  const s = completed.find((x) => x.weekReflection)
  if (!s?.weekReflection) return null
  if (new Date(s.completedAt || s.date).getTime() < nowMs - REFLECTION_DAYS * DAY_MS) return null
  const r = s.weekReflection
  const parts = [`energy ${r.energyLevel}/5`]
  if (r.overallNotes.trim()) parts.push(`summary: ${clip(r.overallNotes, REFLECTION_CHARS)}`)
  if (r.nextWeekFocus.trim()) parts.push(`wants to focus on: ${clip(r.nextWeekFocus, REFLECTION_CHARS)}`)
  return `Week of ${fmtDate(s.date)}: ${parts.join('; ')}`
}
