import { useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { FixedLayer } from '../layout/FixedLayer'
import { ClawdeMark } from '../shared/ClawdeMark'
import { ConfirmDialog } from '../shared/ConfirmDialog'
import { WorkoutCompanionPicker } from '../feed/WorkoutCompanionPicker'
import { useModal } from '../../hooks/useModal'
import { useSettingsStore, useUnits } from '../../store/useSettingsStore'
import { toWeight } from '../../lib/units'
import { formatSessionDate } from '../../lib/dateUtils'
import { formatElapsed, formatVolume, type WorkoutSummary } from '../../lib/workoutSummary'
import { FEED_CAPTION_LIMIT } from '../../lib/workoutFeed'
import { WorkoutExertion } from '../feel/WorkoutExertion'
import type { Rating, WorkoutCompanions } from '../../types'

export interface SessionCompleteData {
  exertion?: Rating
  comments: string
  companions: WorkoutCompanions
  postToFeed: boolean
  showDetails: boolean
}

interface WorkoutCompleteProps {
  initialExertion?: Rating
  summary: WorkoutSummary
  userId?: string
  onSave: (data: SessionCompleteData) => void
  onFinish: () => void
  onCancel: () => void
  onDelete: () => void
}

export function WorkoutComplete({ initialExertion, summary, userId, onSave, onFinish, onCancel, onDelete }: WorkoutCompleteProps) {
  const panel = useRef<HTMLDivElement>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  useModal(panel, { onEscape: onCancel })

  const [exertion, setExertion] = useState(initialExertion)
  const [comments, setComments] = useState('')
  const [postToFeed, setPostToFeed] = useState(true)
  const showDetails = useSettingsStore((s) => s.shareSetDetails)
  const setShowDetails = useSettingsStore((s) => s.setShareSetDetails)
  const [companions, setCompanions] = useState<WorkoutCompanions>({ friends: [], others: '' })
  const unit = useUnits().weight
  const posting = !!userId && postToFeed
  const commentsTooLong = posting && comments.trim().length > FEED_CAPTION_LIMIT

  function save() {
    onSave({
      exertion,
      comments: comments.trim(),
      companions: { ...companions, others: companions.others.trim() },
      postToFeed: posting,
      showDetails,
    })
    onFinish()
  }

  return (
    <FixedLayer>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label="Workout complete"
        tabIndex={-1}
        className="absolute inset-0 z-50 overflow-y-auto overscroll-contain outline-none bg-[#050505] fade-in"
        style={{ backgroundImage: 'radial-gradient(ellipse 120% 420px at 50% 0, rgba(217,119,86,0.28), transparent 70%)' }}
      >
        <div className="w-full max-w-md mx-auto px-5 pt-safe pb-edge flex flex-col gap-6">
          <div className="pt-8">
            <p className="font-mono text-2xs font-bold uppercase tracking-[0.12em] text-[#a39e98]">
              {summary.title} · {formatSessionDate(summary.date)}
            </p>
            <h2 className="font-pixel uppercase text-3xl leading-none tracking-[0.02em] text-[#f5f5f0] mt-3">
              Workout complete
            </h2>
          </div>

          <div className="grid grid-cols-[1fr_auto] items-center gap-5">
            <dl className="flex flex-col divide-y divide-[#272523] border-y border-[#272523]">
              <Stat label="Reps" value={String(summary.reps)} />
              <Stat label="Sets" value={String(summary.sets)} />
              <Stat label="Elapsed" value={formatElapsed(summary.durationSeconds)} />
              <Stat label="Lifted" value={formatVolume(summary.totalVolumeKg, unit)} />
            </dl>
            <div className="relative">
              <div aria-hidden className="absolute inset-0 -m-4 rounded-full bg-[#d97756]/20 blur-2xl" />
              <ClawdeMark size={120} cheer sweat className="relative" />
            </div>
          </div>

          {summary.pbs.length > 0 && (
            <section className="rounded-[1.75rem] bg-[#121211] dot-grid border border-[#272523] p-5">
              <h3 className="text-lg font-bold leading-none text-[#e07f5e]">
                New PB{summary.pbs.length > 1 ? 's' : ''}!
              </h3>
              <ul className="mt-4 flex flex-col gap-2.5">
                {summary.pbs.map((pb) => (
                  <li key={pb.name} className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-medium text-[#f5f5f0] truncate">{pb.name}</span>
                    <span className="font-mono text-sm font-bold text-[#f5f5f0] tabular-nums shrink-0">
                      {toWeight(pb.weightKg, unit)}{unit} × {pb.reps}
                      <span className="font-normal text-[#9a948e]"> ↑{+(toWeight(pb.weightKg, unit) - toWeight(pb.previousKg, unit)).toFixed(1)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <WorkoutExertion value={exertion} onChange={setExertion} />
          <div className="space-y-3">
            <label htmlFor="wc-comments" className="text-sm font-semibold text-[#f5f5f0]">Workout comments</label>
            <textarea
              id="wc-comments"
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              placeholder="How did your workout go?"
              rows={3}
              className="mt-2 block w-full resize-y rounded-2xl border border-[#66615c] bg-[#121211] px-4 py-3 text-base text-[#f5f5f0] placeholder-[#8a847e]"
            />
            <WorkoutCompanionPicker userId={userId} value={companions} onChange={setCompanions} />
            {userId && (
              <label className="flex min-h-12 items-start gap-3 rounded-2xl border border-[#333] bg-[#121211] p-3">
                <input type="checkbox" checked={postToFeed} onChange={(e) => setPostToFeed(e.target.checked)}
                  aria-labelledby="wc-post-label" aria-describedby="wc-post-description"
                  className="mt-0.5 size-5 shrink-0 accent-[#e07f5e]" />
                <span>
                  <span id="wc-post-label" className="block text-sm font-semibold text-[#f5f5f0]">Post to feed</span>
                  <span id="wc-post-description" className="block text-sm text-[#a39e98]">Friends can see this workout summary, your comments, and who you worked out with on Home.</span>
                </span>
              </label>
            )}
            {posting && (
              <label className="flex min-h-12 items-start gap-3 rounded-2xl border border-[#333] bg-[#121211] p-3">
                <input type="checkbox" checked={showDetails} onChange={(e) => setShowDetails(e.target.checked)}
                  aria-labelledby="wc-details-label" aria-describedby="wc-details-description"
                  className="mt-0.5 size-5 shrink-0 accent-[#e07f5e]" />
                <span>
                  <span id="wc-details-label" className="block text-sm font-semibold text-[#f5f5f0]">Show weights and times</span>
                  <span id="wc-details-description" className="block text-sm text-[#a39e98]">Friends see what you lifted or held in each set.</span>
                </span>
              </label>
            )}
            {commentsTooLong && (
              <p role="status" className="text-sm text-[#e07f5e]">Shorten your comments to {FEED_CAPTION_LIMIT} characters to post.</p>
            )}
          </div>

          <div className="flex flex-col gap-2.5 pt-2">
            <Pill onClick={save} disabled={commentsTooLong}>Save workout</Pill>
            <Pill ghost onClick={onCancel}>Cancel</Pill>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="self-center flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-[0.1em] text-[#a35a4a] hover:text-red-400 py-3 px-4"
            >
              <Trash2 size={14} aria-hidden /> Delete workout
            </button>
          </div>
        </div>
      </div>

      {confirmDelete && (
        <ConfirmDialog
          icon={<Trash2 size={20} />}
          title="Delete this workout?"
          confirmLabel="Delete"
          onConfirm={() => { setConfirmDelete(false); onDelete() }}
          onCancel={() => setConfirmDelete(false)}
        >
          Every set you logged in {summary.title} is thrown away, and the session goes back to not started. This can’t be undone.
        </ConfirmDialog>
      )}
    </FixedLayer>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2.5">
      <dt className="font-mono text-2xs font-bold uppercase tracking-[0.12em] text-[#9a948e]">{label}</dt>
      <dd className="text-lg font-semibold text-[#f5f5f0] tabular-nums truncate">{value}</dd>
    </div>
  )
}

function Pill({ ghost, disabled, onClick, children }: { ghost?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`min-h-12 px-6 rounded-full text-base font-medium border-[1.5px] transition-all duration-150 active:scale-[0.98] disabled:opacity-50 ${
        ghost
          ? 'bg-transparent text-[#f5f5f0] border-[#3a3735] hover:border-[#f5f5f0]'
          : 'bg-[#f5f5f0] text-[#050505] border-[#f5f5f0] hover:bg-accent-fill hover:border-accent-fill hover:text-white'
      }`}
    >
      {children}
    </button>
  )
}
