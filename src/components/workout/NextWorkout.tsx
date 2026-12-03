import { Calendar, CheckCircle, ChevronRight } from 'lucide-react'
import { Card, CardSection } from '../shared/Card'
import { Button } from '../shared/Button'
import { Badge } from '../shared/Badge'
import { SessionIcon } from '../shared/SessionIcon'
import { useUnits } from '../../store/useSettingsStore'
import { localize } from '../../lib/units'
import { getWeekday, formatDuration } from '../../lib/dateUtils'
import type { Intensity, LoggedSession, PlannedSession } from '../../types'

export function NoPlanCTA({ onPlan, tracker }: { onPlan: () => void; tracker?: boolean }) {
  return (
    <div>
      <div className="rounded-3xl bg-gradient-to-br from-[#d97756]/10 to-[#1a1a1a] border border-[#d97756]/20 p-6 flex flex-col items-center text-center gap-4">
        <div className="w-14 h-14 rounded-3xl bg-[#d97756]/15 flex items-center justify-center">
          <Calendar size={28} className="text-[#d97756]" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-[#f5f5f0]">{tracker ? 'Bring in your plan' : 'Plan Your Week'}</h2>
          <p className="text-sm text-[#949494] mt-1 leading-relaxed">
            {tracker
              ? 'Paste this week of your plan and Clawde converts it for the app, so you can log it here.'
              : 'Select your available training days, add any notes, and let Clawde create your personalised workout plan.'}
          </p>
        </div>
        <Button onClick={onPlan} size="lg" fullWidth>
          <Calendar size={18} />
          {tracker ? 'Convert my plan' : 'Plan This Week'}
        </Button>
      </div>
    </div>
  )
}

export function WeekCompleteBanner({ onPlan }: { onPlan: () => void }) {
  return (
    <div className="rounded-3xl bg-gradient-to-br from-emerald-500/10 to-[#1a1a1a] border border-emerald-500/20 p-6 flex flex-col items-center text-center gap-4">
      <div className="w-14 h-14 rounded-3xl bg-emerald-500/15 flex items-center justify-center">
        <CheckCircle size={28} className="text-emerald-400" />
      </div>
      <div>
        <h2 className="text-xl font-bold text-[#f5f5f0]">Week complete!</h2>
        <p className="text-sm text-[#949494] mt-1">All sessions done. Plan your next week to keep the momentum.</p>
      </div>
      <Button onClick={onPlan} size="lg" fullWidth>
        <Calendar size={18} />
        Plan Next Week
      </Button>
    </div>
  )
}

export function CurrentWorkoutCard({ session, now }: { session: LoggedSession; now: number }) {
  const units = useUnits()
  const minutes = Math.max(0, Math.floor((now - Date.parse(session.startedAt)) / 60000))
  return (
    <Card accent glow to={`/session/${session.plannedSessionId}`}>
      <div className="bg-gradient-to-br from-[#d97756]/8 to-transparent">
        <CardSection className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-accent-fill flex items-center justify-center shrink-0">
            <SessionIcon type={session.type} size={20} className="text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-[#d97756] uppercase tracking-widest">
              In progress · {minutes < 1 ? 'just started' : `${formatDuration(minutes)} in`}
            </p>
            <h2 className="text-lg font-bold text-[#f5f5f0] leading-tight mt-0.5 truncate">{localize(session.title, units)}</h2>
            <p className="text-sm text-[#949494] mt-0.5">Pick up where you left off</p>
          </div>
          <ChevronRight size={18} className="text-[#d97756] shrink-0" aria-hidden />
        </CardSection>
      </div>
    </Card>
  )
}

export function NextSessionCard({ session }: { session: PlannedSession }) {
  const units = useUnits()
  return (
    <Card accent glow to={`/session/${session.id}`}>
      <div className="bg-gradient-to-br from-[#d97756]/8 to-transparent">
        <CardSection>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#d97756]/15 flex items-center justify-center">
                <SessionIcon type={session.type} size={16} className="text-[#d97756]" />
              </div>
              <span className="text-sm font-medium text-[#d97756]">
                {getWeekday(session.date)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Badge label={session.intensity} variant={session.intensity as Intensity} />
              <ChevronRight size={16} className="text-[#858585]" aria-hidden />
            </div>
          </div>

          <h2 className="text-xl font-bold text-[#f5f5f0] leading-tight">{localize(session.title, units)}</h2>
          <p className="text-sm text-[#949494] mt-1">{localize(session.focus, units)}</p>

          <div className="flex items-center gap-4 mt-4 pt-4 border-t border-[#2a2a2a]">
            <StatPill label={formatDuration(session.estimatedMinutes)} icon="⏱" />
            {session.exercises && <StatPill label={`${session.exercises.length} exercises`} icon="💪" />}
          </div>
        </CardSection>
      </div>
    </Card>
  )
}

function StatPill({ label, icon }: { label: string; icon: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-sm" aria-hidden>{icon}</span>
      <span className="text-xs text-[#949494]">{label}</span>
    </div>
  )
}
