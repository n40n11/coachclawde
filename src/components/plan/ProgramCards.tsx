import { Sparkles } from 'lucide-react'
import { ChoiceChip, ChoiceGroup } from '../shared/Choice'
import { chipLook } from '../shared/chipLook'
import { KIT_LABEL, type ProgramKit } from '../../lib/programLibrary'
import type { DayFilter, ProgramFit } from '../../lib/programTemplates'

export type KitFilter = ProgramKit | 'all'

const KIT_OPTIONS: [KitFilter, string][] = [['all', 'All'], ['barbell', 'Gym'], ['dumbbells', 'Dumbbells'], ['bodyweight', 'Bodyweight']]
const DAY_OPTIONS: [DayFilter, string][] = [['any', 'Any days'], ['2-3', '2–3 days'], ['4', '4 days'], ['5-6', '5–6 days']]

const chip = (on: boolean) => chipLook(on, 'block px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap')

export function ProgramCards({ fits, shown, currentId, kit, days, onKit, onDays, onOpen }: {
  fits: ProgramFit[]
  shown: ProgramFit[]
  currentId?: string
  kit: KitFilter
  days: DayFilter
  onKit: (k: KitFilter) => void
  onDays: (d: DayFilter) => void
  onOpen: (id: string) => void
}) {
  const bestId = fits[0]?.program.id
  return (
    <section aria-labelledby="programs-heading" className="flex flex-col gap-3">
      <h2 id="programs-heading" className="text-sm font-medium text-[#a8a29e]">Proven programs</h2>
      <ChoiceGroup legend="Equipment" legendClassName="sr-only" className="flex gap-1.5 overflow-x-auto -mx-4 px-4 [scrollbar-width:none]">
        {KIT_OPTIONS.map(([value, label]) => (
          <ChoiceChip key={value} name="program-kit" value={value} checked={kit === value} onChange={() => onKit(value)} className="shrink-0">
            <span className={chip(kit === value)}>{label}</span>
          </ChoiceChip>
        ))}
      </ChoiceGroup>
      <ChoiceGroup legend="Days a week" legendClassName="sr-only" className="flex gap-1.5 overflow-x-auto -mx-4 px-4 [scrollbar-width:none]">
        {DAY_OPTIONS.map(([value, label]) => (
          <ChoiceChip key={value} name="program-days" value={value} checked={days === value} onChange={() => onDays(value)} className="shrink-0">
            <span className={chip(days === value)}>{label}</span>
          </ChoiceChip>
        ))}
      </ChoiceGroup>

      {shown.length === 0 ? (
        <div className="rounded-3xl bg-[#161616] border border-[#2a2a2a] px-5 py-4 flex items-center justify-between gap-3">
          <p className="text-sm text-[#a8a29e]">No programs match these filters.</p>
          <button type="button" onClick={() => { onKit('all'); onDays('any') }} className="text-sm font-medium text-[#d97756] hover:underline shrink-0">
            Clear filters
          </button>
        </div>
      ) : (
        <ul className="flex gap-3 overflow-x-auto snap-x snap-mandatory -mx-4 px-4 scroll-px-4 pb-1 [scrollbar-width:none]">
          {shown.map(({ program: p, available }) => (
            <li key={p.id} className="snap-start shrink-0 w-[15.5rem] flex">
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => onOpen(p.id)}
                className={`w-full flex flex-col text-left rounded-3xl p-4 border transition-all active:scale-[0.98] ${
                  p.id === bestId ? 'bg-[#d97756]/10 border-[#d97756]/50' : 'bg-[#161616] border-[#2a2a2a] hover:border-[#3a3a3a]'
                }`}
              >
                <span className="flex flex-wrap items-center gap-1.5 min-h-5">
                  {p.id === bestId && (
                    <span className="flex items-center gap-1 text-2xs font-semibold uppercase tracking-wide text-[#d97756] bg-[#d97756]/15 rounded-full px-2 py-0.5">
                      <Sparkles size={11} aria-hidden /> Best match
                    </span>
                  )}
                  {p.id === currentId && (
                    <span className="text-2xs font-semibold uppercase tracking-wide text-[#a8a29e] bg-[#2a2a2a] rounded-full px-2 py-0.5">Current</span>
                  )}
                  {!available && (
                    <span className="text-2xs font-semibold uppercase tracking-wide text-amber-300 bg-amber-500/10 rounded-full px-2 py-0.5">Needs {KIT_LABEL[p.kit].toLowerCase()}</span>
                  )}
                </span>
                <span className="block text-lg mt-2 leading-none tracking-wider" aria-hidden>{[...new Set(p.workouts.map((w) => w.emoji))].join('')}</span>
                <span className="block text-base font-semibold text-[#f5f5f0] mt-2 leading-tight">{p.name}</span>
                <span className="block text-xs text-[#858585] mt-0.5">{p.author}</span>
                <span className="block text-xs text-[#a8a29e] mt-2 leading-snug line-clamp-3">{p.summary}</span>
                <span className="block text-xs text-[#949494] mt-auto pt-3">
                  {KIT_LABEL[p.kit]} · {p.days.ideal} days · ~{p.minutes} min
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
