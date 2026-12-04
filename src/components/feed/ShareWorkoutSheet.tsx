import { useState, type FormEvent } from 'react'
import { BottomSheet, SheetCloseButton } from '../shared/BottomSheet'
import { Button } from '../shared/Button'
import { FEED_CAPTION_LIMIT, publishWorkout, workoutPostDetails } from '../../lib/workoutFeed'
import { formatWorkoutTime } from '../../lib/workoutSummary'
import { WorkoutCompanionPicker } from './WorkoutCompanionPicker'
import type { LoggedSession, WorkoutCompanions } from '../../types'
import { useSettingsStore } from '../../store/useSettingsStore'

interface ShareWorkoutSheetProps {
  userId: string
  authorName: string
  workout: LoggedSession
  onClose: () => void
  onPublished: () => void
}

export function ShareWorkoutSheet({ userId, authorName, workout, onClose, onPublished }: ShareWorkoutSheetProps) {
  const [caption, setCaption] = useState('')
  const [companions, setCompanions] = useState<WorkoutCompanions>({ friends: workout.companions?.friends ?? [], others: '' })
  const [posting, setPosting] = useState(false)
  const showDetails = useSettingsStore((s) => s.shareSetDetails)
  const setShowDetails = useSettingsStore((s) => s.setShareSetDetails)
  const [error, setError] = useState('')
  const { title, durationSeconds } = workoutPostDetails(workout)
  const close = () => { if (!posting) onClose() }

  async function share(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (posting) return
    setPosting(true)
    setError('')
    try {
      await publishWorkout(userId, authorName, workout, caption, companions, showDetails)
      onPublished()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not share this workout.')
      setPosting(false)
    }
  }

  return (
    <BottomSheet label="Share workout" onClose={close}>
      <div className="flex shrink-0 items-center justify-between px-5 pt-4">
        <h2 className="text-lg font-semibold text-[#f5f5f0]">Share workout</h2>
        {!posting && <SheetCloseButton onClose={close} />}
      </div>
      <form onSubmit={share} className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 pt-2 pb-edge">
        <p className="text-sm text-[#a8a29e]">Your friends will see this workout summary, your caption, and any workout partners you include.</p>
        <div className="rounded-xl border border-[#2a2a2a] bg-[#161616] px-3 py-2">
          <p className="wrap-anywhere font-semibold text-[#f5f5f0]">{title}</p>
          {durationSeconds !== null && <p className="text-sm text-[#949494]">{formatWorkoutTime(durationSeconds)}</p>}
        </div>
        <label className="flex flex-col gap-2 text-sm font-semibold text-[#f5f5f0]">
          Caption (optional)
          <textarea value={caption} maxLength={FEED_CAPTION_LIMIT} rows={3}
            onChange={(e) => setCaption(e.target.value)}
            className="w-full resize-y rounded-xl border border-[#333] bg-[#161616] px-3 py-2.5 text-base font-normal" />
        </label>
        <WorkoutCompanionPicker userId={userId} value={companions} onChange={setCompanions} />
        <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-[#f5f5f0]">
          <input type="checkbox" checked={showDetails} onChange={(e) => setShowDetails(e.target.checked)}
            className="size-5 shrink-0 accent-[#e07f5e]" />
          Show weights and times
        </label>
        <p role="alert" className="empty:hidden text-sm text-red-400">{error}</p>
        <Button type="submit" loading={posting} fullWidth>Post to feed</Button>
      </form>
    </BottomSheet>
  )
}
