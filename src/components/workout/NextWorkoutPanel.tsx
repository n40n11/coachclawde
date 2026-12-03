import { useNavigate } from 'react-router-dom'
import { ChevronRight, Dumbbell } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAppStore } from '../../store/useAppStore'
import { useCurrentWorkout, useNow } from '../../hooks/useCurrentWorkout'
import { useUnits } from '../../store/useSettingsStore'
import { localize } from '../../lib/units'
import { getWeekday } from '../../lib/dateUtils'
import { toLocalISODate } from '../../lib/weekUtils'
import { pickNextWorkout, type NextWorkout } from '../../lib/appShell'
import { CurrentWorkoutCard, NextSessionCard, NoPlanCTA, WeekCompleteBanner } from './NextWorkout'

function useNextWorkout(): { next: NextWorkout; now: number; tracker: boolean } {
  const plan = useAppStore((s) => s.getCurrentWeekPlan())
  const logs = useAppStore((s) => s.loggedSessions)
  const tracker = useAppStore((s) => !!s.profile.goal?.tracker)
  const now = useNow(true, 15_000)
  const current = useCurrentWorkout(now)
  return { next: pickNextWorkout(plan, logs, current, toLocalISODate(new Date(now))), now, tracker }
}

export function NextWorkoutPanel() {
  const navigate = useNavigate()
  const { next, now, tracker } = useNextWorkout()
  return (
    <section aria-labelledby="next-workout-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between px-1">
        <h2 id="next-workout-title" className="text-xs text-[#858585] uppercase tracking-widest font-medium">Next workout</h2>
        <Link to="/workout" className="inline-flex min-h-9 items-center gap-1 text-xs font-medium text-[#e39479] hover:underline">
          This week <ChevronRight size={14} aria-hidden />
        </Link>
      </div>
      {next.kind === 'resume' && <CurrentWorkoutCard session={next.session} now={now} />}
      {next.kind === 'start' && <NextSessionCard session={next.session} />}
      {next.kind === 'no-plan' && <NoPlanCTA tracker={tracker} onPlan={() => navigate('/plan')} />}
      {next.kind === 'week-done' && <WeekCompleteBanner onPlan={() => navigate('/plan')} />}
      {next.kind === 'none-upcoming' && (
        <p className="rounded-2xl border border-[#2a2a2a] bg-[#161616] px-4 py-3 text-sm text-[#a8a29e]">
          Nothing else is scheduled this week. Missed sessions are on <Link to="/workout" className="text-[#e39479] hover:underline">Workout</Link>.
        </p>
      )}
    </section>
  )
}

export function NextWorkoutLink() {
  const units = useUnits()
  const { next } = useNextWorkout()
  const { to, label, detail } =
    next.kind === 'resume' ? { to: `/session/${next.session.plannedSessionId}`, label: 'Resume workout', detail: localize(next.session.title, units) }
    : next.kind === 'start' ? { to: `/session/${next.session.id}`, label: 'Next workout', detail: `${getWeekday(next.session.date)} · ${localize(next.session.title, units)}` }
    : next.kind === 'no-plan' ? { to: '/plan', label: 'Next workout', detail: 'Plan your week' }
    : { to: '/workout', label: 'Next workout', detail: next.kind === 'week-done' ? 'Week complete' : 'Nothing scheduled' }
  return (
    <Link to={to} className="flex items-center gap-3 rounded-2xl border border-[#d97756]/25 bg-[#d97756]/10 px-3 py-2.5 hover:bg-[#d97756]/15">
      <Dumbbell size={18} className="shrink-0 text-[#d97756]" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-2xs font-medium uppercase tracking-widest text-[#d97756]">{label}</span>
        <span className="block truncate text-sm font-semibold text-[#f5f5f0]">{detail}</span>
      </span>
      <ChevronRight size={16} className="shrink-0 text-[#d97756]" aria-hidden />
    </Link>
  )
}
