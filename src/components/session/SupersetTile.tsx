import { useState } from 'react'
import { ChevronDown, ChevronUp, CircleQuestionMark, Info } from 'lucide-react'
import type { LoggedExercise, LoggedSet, PlannedExercise } from '../../types'
import { SetRow } from './SetRow'
import { supersetPosition } from '../../lib/superset'
import { useUnits } from '../../store/useSettingsStore'
import { localize } from '../../lib/units'

const TINTS = [
  { text: 'text-[#d97756]', bar: 'border-l-[#d97756]', chip: 'bg-[#d97756]/15 text-[#d97756]' },
  { text: 'text-sky-400', bar: 'border-l-sky-400', chip: 'bg-sky-400/15 text-sky-400' },
  { text: 'text-violet-400', bar: 'border-l-violet-400', chip: 'bg-violet-400/15 text-violet-400' },
]
const tint = (n: number) => TINTS[n % TINTS.length]
const letter = (n: number) => String.fromCharCode(65 + n)
const noteOf = (ex: PlannedExercise) => (ex.coachNotes ?? '').replace(/superset with the next exercise[^.]*\.?/i, '').trim()

interface SupersetTileProps {
  group: number[]
  logged: LoggedExercise[]
  plannedOf: (le: LoggedExercise, i: number) => PlannedExercise | undefined
  activeId: string | undefined
  inProgress: { exerciseIdx: number; setIndex: number; since: number } | null
  onGuide: (exercise: PlannedExercise) => void
  onActivate: (plannedExerciseId: string) => void
  onUpdateSet: (exerciseIdx: number, setIdx: number, updates: Partial<LoggedSet>) => void
  onSetComplete: (exerciseIdx: number, setIdx: number, payload?: Partial<LoggedSet>) => void
  onSetUncomplete: (exerciseIdx: number, setIdx: number) => void
  onSetConfirm: (exerciseIdx: number, setIdx: number) => void
}

export function SupersetTile({ group, logged, plannedOf, activeId, inProgress, onGuide, onActivate, onUpdateSet, onSetComplete, onSetUncomplete, onSetConfirm }: SupersetTileProps) {
  const units = useUnits()
  const members = group
    .map((i, n) => ({ i, n, le: logged[i], ex: plannedOf(logged[i], i) }))
    .filter((m): m is typeof m & { ex: PlannedExercise } => !!m.ex)
  const isActive = members.some((m) => m.le.plannedExerciseId === activeId)
  const timing = inProgress != null && group.includes(inProgress.exerciseIdx)
  const [expanded, setExpanded] = useState(isActive)
  const [prevTiming, setPrevTiming] = useState(timing)
  if (timing !== prevTiming) {
    setPrevTiming(timing)
    if (timing) setExpanded(true)
  }

  const pos = supersetPosition(group, logged)
  const allDone = pos.nextIdx == null
  const upNext = pos.nextIdx != null ? logged[pos.nextIdx].name : null
  const toggle = () => {
    setExpanded((e) => !e)
    const first = members.find((m) => m.le.sets.some((s) => !s.completed && !s.skipped)) ?? members[0]
    if (first) onActivate(first.le.plannedExerciseId)
  }

  return (
    <section
      aria-label={`Superset: ${members.map((m) => m.ex.name).join(', ')}`}
      className={`scroll-mt-3 rounded-[2rem] border overflow-hidden transition-colors ${
        isActive
          ? 'border-[#d97756]/40 bg-gradient-to-br from-[#d97756]/5 to-[#161616]'
          : allDone
          ? 'border-emerald-500/20 bg-[#161616]'
          : 'border-[#2a2a2a] bg-[#161616]'
      }`}
    >
      <div className="pt-3 pb-1">
        {members.map(({ le, ex, n }) => {
          const done = le.sets.filter((s) => s.completed).length
          return (
            <div key={ex.id} data-exercise={ex.id} className="flex items-center pr-2">
              <button
                type="button"
                aria-expanded={expanded}
                onClick={toggle}
                className="flex-1 min-w-0 flex items-center gap-3 pl-4 pr-2 py-1.5 text-left"
              >
                <span aria-hidden className={`w-5 h-5 shrink-0 rounded-md text-2xs font-bold flex items-center justify-center ${tint(n).chip}`}>
                  {letter(n)}
                </span>
                <span aria-hidden className="flex gap-1 shrink-0">
                  {ex.sets.map((_, s) => (
                    <span
                      key={s}
                      className={`w-2 h-2 rounded-full transition-colors ${
                        le.sets[s]?.unconfirmed ? 'bg-[#d97756]' : le.sets[s]?.completed ? 'bg-emerald-400' : isActive ? 'bg-[#d97756]/40' : 'bg-[#2a2a2a]'
                      }`}
                    />
                  ))}
                </span>
                <span className="flex-1 min-w-0">
                  <span className={`block truncate font-semibold text-sm leading-tight ${done === ex.sets.length ? 'text-[#949494] line-through' : 'text-[#f5f5f0]'}`}>
                    {ex.name}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => onGuide(ex)}
                aria-label={`How to do ${ex.name}`}
                className="relative hit-target w-9 h-9 rounded-xl flex items-center justify-center text-[#949494] hover:text-[#d97756] hover:bg-[#d97756]/10 transition-colors shrink-0"
              >
                <CircleQuestionMark size={18} aria-hidden />
              </button>
            </div>
          )
        })}
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={expanded ? 'Collapse superset' : 'Expand superset'}
          onClick={toggle}
          className="w-full flex items-center gap-2 pl-4 pr-4 pt-1 pb-3 text-left text-xs"
        >
          <span className="font-medium uppercase tracking-widest text-[#d97756] shrink-0">Superset</span>
          <span className="flex-1 min-w-0 truncate text-[#858585] tabular-nums">
            {upNext ? `Round ${pos.round} of ${pos.rounds} · Next: ${upNext}` : `${pos.rounds} rounds done`}
          </span>
          {expanded ? <ChevronUp size={16} aria-hidden className="text-[#858585] shrink-0" /> : <ChevronDown size={16} aria-hidden className="text-[#858585] shrink-0" />}
        </button>
      </div>

      {expanded && (
        <div className="px-4 pb-4 flex flex-col gap-2 [--nest-radius:2rem] [--nest-inset:1rem]">
          {members.filter((m) => noteOf(m.ex)).map(({ ex, n }) => (
            <div key={ex.id} className="flex items-start gap-2 bg-[#d97756]/8 rounded-nested px-3 py-2.5">
              <Info size={13} className={`mt-0.5 shrink-0 ${tint(n).text}`} aria-hidden />
              <p className="text-xs text-[#d97756]/90"><span className={`font-semibold ${tint(n).text}`}>{letter(n)}</span> {localize(noteOf(ex), units)}</p>
            </div>
          ))}
          {Array.from({ length: pos.rounds }, (_, round) => (
            <div key={round} className="flex flex-col gap-1.5">
              <p className="px-1 pt-1 text-2xs uppercase tracking-widest text-[#858585]">Round {round + 1}</p>
              {members.map(({ i, n, le, ex }) => {
                const set = ex.sets[round]
                if (!set) return null
                return (
                  <div key={ex.id} className={`@container border-l-2 pl-2 rounded-l-sm ${tint(n).bar}`}>
                    <p className={`px-1 pb-1 text-xs font-medium truncate ${tint(n).text}`}>{letter(n)} · {ex.name}</p>
                    <SetRow
                      setIndex={round}
                      plannedSet={set}
                      loggedSet={le.sets[round]}
                      onUpdate={(updates) => onUpdateSet(i, round, updates)}
                      onComplete={(payload) => onSetComplete(i, round, payload)}
                      onUncomplete={() => onSetUncomplete(i, round)}
                      onConfirm={() => onSetConfirm(i, round)}
                      inProgressSince={inProgress?.exerciseIdx === i && inProgress.setIndex === round ? inProgress.since : undefined}
                    />
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
