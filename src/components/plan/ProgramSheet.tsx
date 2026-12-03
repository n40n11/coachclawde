import type { ReactNode } from 'react'
import { AlertCircle, Dumbbell, ExternalLink, Sparkles } from 'lucide-react'
import { BottomSheet, SheetCloseButton } from '../shared/BottomSheet'
import { Button } from '../shared/Button'
import { formatSessionDate } from '../../lib/dateUtils'
import { setsLabel, type ProgramFit } from '../../lib/programTemplates'
import type { WeekPlan } from '../../types'
import { KIT_LABEL } from '../../lib/programLibrary'

export function ProgramSheet({
  fit: { program: p, reasons, available }, best, current, dayPicker, preview, replacesPlan, niggles, launching, ai, onStart, onTailor, onClose,
}: {
  fit: ProgramFit
  best: boolean
  current: boolean
  dayPicker: ReactNode
  preview?: WeekPlan
  replacesPlan: boolean
  niggles: boolean
  launching: boolean
  ai: string
  onStart: () => void
  onTailor: () => void
  onClose: () => void
}) {
  return (
    <BottomSheet label={p.name} onClose={onClose}>
      <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
        <div className="min-w-0">
          {(best || current) && (
            <span className="flex flex-wrap gap-1.5 mb-1.5">
              {best && (
                <span className="flex items-center gap-1 text-2xs font-semibold uppercase tracking-wide text-[#d97756] bg-[#d97756]/15 rounded-full px-2 py-0.5">
                  <Sparkles size={11} aria-hidden /> Best match
                </span>
              )}
              {current && <span className="text-2xs font-semibold uppercase tracking-wide text-[#a8a29e] bg-[#2a2a2a] rounded-full px-2 py-0.5">Current</span>}
            </span>
          )}
          <h2 className="text-lg font-semibold text-[#f5f5f0] leading-tight">{p.name}</h2>
          <p className="text-xs text-[#949494] mt-0.5">{p.author} · {KIT_LABEL[p.kit]} · best on {p.days.ideal} days · ~{p.minutes} min</p>
        </div>
        <SheetCloseButton onClose={onClose} />
      </div>

      <div className="flex-1 overflow-y-auto px-5 pb-4 flex flex-col gap-4">
        <p className="text-sm text-[#a8a29e]">{p.provenance}</p>
        {available ? reasons.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Why it fits you">
            {reasons.map((r) => <li key={r} className="text-xs text-[#d97756] bg-[#d97756]/10 rounded-full px-2.5 py-1">{r}</li>)}
          </ul>
        ) : (
          <p className="flex items-start gap-2 text-xs text-amber-300 bg-amber-500/10 rounded-2xl px-3 py-2.5">
            <AlertCircle size={14} className="shrink-0 mt-0.5" aria-hidden />
            Needs {KIT_LABEL[p.kit].toLowerCase()} equipment, which isn't in your setup. You can still start it.
          </p>
        )}

        <section aria-labelledby="workouts-heading" className="flex flex-col gap-2">
          <h3 id="workouts-heading" className="text-xs font-semibold text-[#949494] uppercase tracking-widest">
            {p.workouts.length === 1 ? 'The workout' : `${p.workouts.length} workouts${p.phases ? ', one part at a time' : ', in rotation'}`}
          </h3>
          {p.workouts.map((w) => (
            <div key={w.key} className="rounded-2xl bg-[#1a1a1a] border border-[#2a2a2a] px-4 py-3">
              <p className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-semibold text-[#f5f5f0]"><span aria-hidden className="mr-1.5">{w.emoji}</span>{w.title}</span>
                <span className="text-xs text-[#949494] shrink-0">~{w.minutes} min</span>
              </p>
              <p className="text-xs text-[#858585] mt-0.5">{w.focus}</p>
              <ul className="mt-2 flex flex-col gap-1">
                {w.exercises.map((e) => (
                  <li key={e.name} className="flex justify-between gap-3 text-sm">
                    <span className="text-[#d6d3d1]">{e.name}</span>
                    <span className="text-[#949494] shrink-0 tabular-nums">{setsLabel(e)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        <p className="text-xs text-[#949494]"><span className="text-[#a8a29e] font-medium">Progression: </span>{p.progression}</p>
        {p.source && (
          <a href={p.source} target="_blank" rel="noreferrer" className="self-start flex items-center gap-1.5 text-xs font-medium text-[#d97756] hover:underline">
            Read the original <ExternalLink size={12} aria-hidden />
          </a>
        )}

        <div className="rounded-3xl bg-[#161616] border border-[#2a2a2a] px-4 py-4">
          {dayPicker}
          {preview && preview.sessions.length > 0 && (
            <ul className="mt-3 flex flex-col gap-1" aria-label="Your week">
              {preview.sessions.map((s) => (
                <li key={s.id} className="flex justify-between gap-3 text-xs">
                  <span className="text-[#949494]">{formatSessionDate(s.date)}</span>
                  <span className="text-[#d6d3d1] truncate">{s.title}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {replacesPlan && (
          <p className="flex items-start gap-2 text-xs text-[#d97756]">
            <AlertCircle size={14} className="shrink-0 mt-0.5" aria-hidden />
            You already have a plan for that week. Starting this replaces it (sessions you've finished stay).
          </p>
        )}
      </div>

      <div className="px-4 pb-edge pt-3 border-t border-[#2a2a2a] flex flex-col gap-2">
        <Button onClick={onStart} disabled={!preview} fullWidth size="lg">
          <Dumbbell size={18} />
          Start this week
        </Button>
        <Button variant="secondary" onClick={onTailor} disabled={!preview} loading={launching} fullWidth>
          {launching ? `Opening ${ai}…` : `Tailor with ${ai}`}
        </Button>
        <p className="text-xs text-[#949494] text-center px-2">
          {niggles
            ? `You have niggles or a medical flag saved: Tailor with ${ai} keeps this program and swaps only what provokes them.`
            : 'Weights come from what you logged.'}
        </p>
      </div>
    </BottomSheet>
  )
}
