import { useState } from 'react'
import { useAppStore } from '../store/useAppStore'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { ShareWorkoutSheet } from '../components/feed/ShareWorkoutSheet'
import { Card, CardSection } from '../components/shared/Card'
import { Badge } from '../components/shared/Badge'
import { Check, ChevronRight, Dumbbell, Share2, Waves, Star, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '../components/shared/ConfirmDialog'
import { ClawdeMark } from '../components/shared/ClawdeMark'
import { formatSessionDate, formatDuration } from '../lib/dateUtils'
import type { Intensity, LoggedSession } from '../types'
import { useUnits } from '../store/useSettingsStore'
import { localize } from '../lib/units'
import { format, parseISO, isSameWeek } from 'date-fns'
import { logWeekStart } from '../lib/weekStatus'

export function History() {
  const { loggedSessions, weekPlans, profile, removeLoggedSession } = useAppStore()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [sharing, setSharing] = useState<LoggedSession>()
  const [editing, setEditing] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [confirmDelete, setConfirmDelete] = useState(false)
  const units = useUnits()

  const completed = [...loggedSessions]
    .filter((s) => s.status === 'complete')
    .sort((a, b) => new Date(b.completedAt || b.date).getTime() - new Date(a.completedAt || a.date).getTime())

  const grouped = groupByWeek(completed)

  function getPlanned(session: (typeof completed)[0]) {
    return weekPlans.flatMap((p) => p.sessions).find((s) => s.id === session.plannedSessionId)
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function stopEditing() {
    setEditing(false)
    setSelected(new Set())
  }

  function shareSelected() {
    const [id] = selected
    setSharing(completed.find((s) => s.id === id))
  }

  function deleteSelected() {
    for (const id of selected) removeLoggedSession(id)
    setConfirmDelete(false)
    stopEditing()
  }

  const allSelected = completed.length > 0 && selected.size === completed.length

  if (completed.length === 0) {
    return (
      <div className="flex flex-1 flex-col">
        <div className="flex-1 flex flex-col items-center justify-center gap-4 px-4 pt-8 pb-tabbar">
          <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-[#241712] to-[#141414] ring-1 ring-[#d97756]/25 flex items-center justify-center">
            <ClawdeMark size={48} sweat />
          </div>
          <div className="text-center">
            <h2 className="text-lg font-bold text-[#f5f5f0]">No sessions yet</h2>
            <p className="text-sm text-[#949494] mt-1">Complete your first session — Clawde's warmed up and waiting.</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex items-center justify-between gap-3 mx-4 mt-4">
        <p className="text-sm text-[#949494]">{`${completed.length} session${completed.length !== 1 ? 's' : ''} completed`}</p>
        <button
          type="button"
          onClick={editing ? stopEditing : () => setEditing(true)}
          className={`relative hit-target h-9 px-3.5 rounded-2xl text-sm font-medium transition-colors ${
            editing ? 'bg-accent-fill text-white' : 'bg-[#1a1a1a] text-[#a8a29e] hover:text-[#f5f5f0]'
          }`}
        >
          {editing ? 'Done' : 'Edit'}
        </button>
      </div>

      {editing && (
        <div className="mx-4 mt-3 flex items-center gap-2 rounded-2xl bg-[#161616] border border-[#2a2a2a] pl-4 pr-1.5 py-1.5 fade-in">
          <p role="status" className="flex-1 text-sm text-[#a8a29e]">
            {selected.size ? `${selected.size} selected` : 'Tick sessions'}
          </p>
          <button
            type="button"
            onClick={() => setSelected(allSelected ? new Set() : new Set(completed.map((s) => s.id)))}
            className="h-9 px-3 rounded-xl text-sm font-medium text-[#a8a29e] hover:text-[#f5f5f0]"
          >
            {allSelected ? 'Select none' : 'Select all'}
          </button>
          {user && (
            <button
              type="button"
              onClick={shareSelected}
              disabled={selected.size !== 1}
              title={selected.size > 1 ? 'Share one session at a time' : undefined}
              className="h-9 px-3 rounded-xl flex items-center gap-1.5 text-sm font-semibold bg-[#d97756]/15 text-[#d97756] hover:bg-[#d97756]/25 disabled:opacity-40 transition-colors"
            >
              <Share2 size={15} aria-hidden />
              Share
            </button>
          )}
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            disabled={!selected.size}
            className="h-9 px-3 rounded-xl flex items-center gap-1.5 text-sm font-semibold bg-red-500/15 text-red-400 hover:bg-red-500/25 disabled:opacity-40 transition-colors"
          >
            <Trash2 size={15} aria-hidden />
            Delete
          </button>
        </div>
      )}

      <div className="flex flex-col gap-6 px-4 pt-4 pb-tabbar">
        {grouped.map(({ weekLabel, sessions }) => (
          <div key={weekLabel}>
            <h2 className="text-xs text-[#858585] uppercase tracking-widest font-medium px-1 mb-3">{weekLabel}</h2>
            <div className="grid grid-cols-1 gap-2 @3xl/app:gap-0 @3xl/app:divide-y @3xl/app:divide-[#292929]">
              {sessions.map((session) => {
                const planned = getPlanned(session)
                const isSelected = selected.has(session.id)
                const body = (
                  <CardSection className="flex items-center gap-3 py-3">
                    <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                      session.type === 'weights' ? 'bg-[#d97756]/15' : 'bg-blue-500/15'
                    }`}>
                      {session.type === 'weights'
                        ? <Dumbbell size={18} className="text-[#d97756]" aria-hidden />
                        : <Waves size={18} className="text-blue-400" aria-hidden />
                      }
                    </div>

                    <div className="flex-1 min-w-0 @3xl/app:grid @3xl/app:grid-cols-2 @3xl/app:items-center">
                      <p className="text-sm font-semibold text-[#f5f5f0] truncate">{localize(session.title, units)}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs text-[#949494]">{formatSessionDate(session.date)}</span>
                        {planned && (
                          <Badge label={planned.intensity} variant={planned.intensity as Intensity} />
                        )}
                        {session.exertion && <span className="text-xs text-[#a8a29e]">Effort {session.exertion}/5</span>}
                        {session.feelings && (
                          <div className="flex items-center gap-0.5">
                            <Star size={10} className="text-[#d97756] fill-[#d97756]" aria-hidden />
                            <span className="text-xs text-[#949494]"><span className="sr-only">felt </span>{session.feelings}/5</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      {planned && <span className="text-xs text-[#858585]">{formatDuration(planned.estimatedMinutes)}</span>}
                      {editing ? (
                        <span
                          aria-hidden
                          className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                            isSelected ? 'bg-accent-fill text-white' : 'border-2 border-[#3a3a3a]'
                          }`}
                        >
                          {isSelected && <Check size={14} strokeWidth={3} />}
                        </span>
                      ) : (
                        <ChevronRight size={14} className="text-[#858585]" aria-hidden />
                      )}
                    </div>
                  </CardSection>
                )
                return editing ? (
                  <label
                    key={session.id}
                    className={`block cursor-pointer @3xl/app:rounded-none @3xl/app:border-0 @3xl/app:bg-transparent bg-[#161616] rounded-3xl border overflow-hidden has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#d97756] ${
                      isSelected ? 'border-[#d97756]/30' : 'border-[#2a2a2a]'
                    }`}
                  >
                    <input type="checkbox" className="sr-only" checked={isSelected} onChange={() => toggle(session.id)} />
                    {body}
                  </label>
                ) : (
                  <Card className="@3xl/app:rounded-none @3xl/app:border-0 @3xl/app:bg-transparent @3xl/app:hover:bg-[#161616]" key={session.id} to={`/session/${session.plannedSessionId}`}>
                    {body}
                  </Card>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      {sharing && user && (
        <ShareWorkoutSheet userId={user.id} authorName={profile.name} workout={sharing}
          onClose={() => setSharing(undefined)} onPublished={() => { stopEditing(); navigate('/') }} />
      )}
      {confirmDelete && (
        <ConfirmDialog
          icon={<Trash2 size={20} />}
          title={`Delete ${selected.size} session${selected.size !== 1 ? 's' : ''}?`}
          confirmLabel="Delete"
          onConfirm={deleteSelected}
          onCancel={() => setConfirmDelete(false)}
        >
          {selected.size === 1 ? 'It' : 'They'} will be removed from your history and progress. This can't be undone.
        </ConfirmDialog>
      )}
    </div>
  )
}

function groupByWeek(sessions: ReturnType<typeof useAppStore.getState>['loggedSessions']) {
  const groups: { weekLabel: string; weekStart: Date; sessions: typeof sessions }[] = []

  for (const session of sessions) {
    const weekStart = parseISO(logWeekStart(session))

    let group = groups.find((g) => isSameWeek(g.weekStart, weekStart, { weekStartsOn: 1 }))
    if (!group) {
      const isThisWeek = isSameWeek(weekStart, new Date(), { weekStartsOn: 1 })
      group = {
        weekLabel: isThisWeek ? 'This week' : `Week of ${format(weekStart, 'dd MMM yyyy')}`,
        weekStart,
        sessions: [],
      }
      groups.push(group)
    }
    group.sessions.push(session)
  }

  return groups
}
