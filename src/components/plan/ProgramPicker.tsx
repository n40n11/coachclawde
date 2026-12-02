import { Fragment } from 'react'
import { ExternalLink, Sparkles } from 'lucide-react'
import { ChoiceChip, ChoiceGroup } from '../shared/Choice'
import { formatSessionDate } from '../../lib/dateUtils'
import type { ProgramFit } from '../../lib/programTemplates'
import type { WeekPlan } from '../../types'

export function ProgramPicker({ fits, currentId, selectedId, onSelect, preview }: {
  fits: ProgramFit[]
  currentId?: string
  selectedId: string
  onSelect: (id: string) => void
  preview?: WeekPlan
}) {
  const bestId = fits[0]?.program.id
  return (
    <ChoiceGroup legend="Proven programs" legendClassName="block text-sm font-medium text-[#a8a29e] mb-3" className="flex flex-col gap-2">
      {fits.map((fit) => {
        const p = fit.program
        const on = p.id === selectedId
        return (
          <Fragment key={p.id}>
            <ChoiceChip
              name="program"
              value={p.id}
              checked={on}
              onChange={() => onSelect(p.id)}
              className={`block text-left rounded-3xl px-4 py-3 border transition-all ${
                on ? 'bg-[#d97756]/12 border-[#d97756]/60' : 'bg-[#161616] border-[#2a2a2a] hover:border-[#3a3a3a]'
              }`}
            >
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[#f5f5f0]">{p.name}</span>
                {p.id === bestId && (
                  <span className="flex items-center gap-1 text-2xs font-semibold uppercase tracking-wide text-[#d97756] bg-[#d97756]/15 rounded-full px-2 py-0.5">
                    <Sparkles size={11} aria-hidden /> Best match
                  </span>
                )}
                {p.id === currentId && (
                  <span className="text-2xs font-semibold uppercase tracking-wide text-[#a8a29e] bg-[#2a2a2a] rounded-full px-2 py-0.5">Current</span>
                )}
              </span>
              <span className="block text-xs text-[#949494] mt-1 leading-snug">{p.summary}</span>
              <span className="block text-xs text-[#858585] mt-1">
                {p.author} · best on {p.days.ideal} days · ~{p.minutes} min
              </span>
            </ChoiceChip>
            {on && <ProgramDetail fit={fit} preview={preview} />}
          </Fragment>
        )
      })}
    </ChoiceGroup>
  )
}

function ProgramDetail({ fit: { program, reasons }, preview }: { fit: ProgramFit; preview?: WeekPlan }) {
  return (
    <div className="rounded-3xl bg-[#161616] border border-[#2a2a2a] px-5 py-4 flex flex-col gap-3">
      <p className="text-sm text-[#a8a29e]">{program.provenance}</p>
      {reasons.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Why it fits you">
          {reasons.map((r) => (
            <li key={r} className="text-xs text-[#d97756] bg-[#d97756]/10 rounded-full px-2.5 py-1">{r}</li>
          ))}
        </ul>
      )}
      {preview && preview.sessions.length > 0 && (
        <ul className="flex flex-col gap-1.5" aria-label="Your week">
          {preview.sessions.map((s) => (
            <li key={s.id} className="rounded-2xl bg-[#1a1a1a] border border-[#2a2a2a] px-3.5 py-2.5">
              <span className="flex items-center justify-between gap-3">
                <span className="text-sm text-[#f5f5f0] truncate">{s.title}</span>
                <span className="text-xs text-[#949494] shrink-0">{formatSessionDate(s.date)}</span>
              </span>
              <span className="block text-xs text-[#858585] mt-0.5">{(s.exercises ?? []).map((e) => e.name).join(' · ')}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-[#949494]"><span className="text-[#a8a29e] font-medium">Progression: </span>{program.progression}</p>
      <a
        href={program.source}
        target="_blank"
        rel="noreferrer"
        className="self-start flex items-center gap-1.5 text-xs font-medium text-[#d97756] hover:underline"
      >
        Read the original <ExternalLink size={12} aria-hidden />
      </a>
    </div>
  )
}
