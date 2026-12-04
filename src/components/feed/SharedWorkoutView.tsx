import { useEffect, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { FullScreenDialog } from '../shared/FullScreenDialog'
import { formatSharedSet, loadSharedWorkout, type SharedWorkout, type WorkoutPost } from '../../lib/workoutFeed'
import { useUnits } from '../../store/useSettingsStore'
import { formatWorkoutTime } from '../../lib/workoutSummary'

export function SharedWorkoutView({ post, onClose }: { post: WorkoutPost; onClose: () => void }) {
  const [summary, setSummary] = useState<SharedWorkout | null>()
  const [error, setError] = useState(false)
  const unit = useUnits().weight
  useEffect(() => {
    let active = true
    const request = import.meta.env.VITE_DEMO_DATA === 'true' && post.author_id.startsWith('demo')
      ? Promise.resolve({ ...post, date: post.created_at.slice(0, 10), exercises: [{
        name: 'Bench press', sets: 3,
        ...(post.show_details !== false && { details: [{ weight_kg: 60, reps: 8 }, { weight_kg: 62.5, reps: 8 }, { weight_kg: 65, reps: 6 }] }),
      }] })
      : loadSharedWorkout(post.author_id, post.session_id)
    void request.then(value => { if (active) setSummary(value) }, () => { if (active) setError(true) })
    return () => { active = false }
  }, [post])
  return <FullScreenDialog title="Workout summary" onClose={onClose}>
    <div>
      <h3 className="text-2xl font-semibold">{summary?.title}</h3>
      {error ? <p role="alert">Could not load this workout.</p> : summary === undefined ? <p role="status">Loading workout…</p>
        : summary === null ? <p>This workout is no longer available.</p> : <>
          <p className="pb-3 text-sm text-[#a8a29e]">{format(parseISO(summary.date), 'MMM d, yyyy')}{summary.duration_seconds !== null && ` · ${formatWorkoutTime(summary.duration_seconds)}`}</p>
          {summary.exercises.length ? <ul className="divide-y divide-[#292929]">{summary.exercises.map((exercise, index) =>
            <li key={index} className="py-3">
              <div className="flex justify-between gap-3"><span>{exercise.name}</span><span className="text-[#a8a29e]">{exercise.sets} {exercise.sets === 1 ? 'set' : 'sets'}</span></div>
              {!!exercise.details?.length && <ol className="mt-2 grid gap-1">{exercise.details.map((set, n) =>
                <li key={n} className="flex gap-3 text-sm"><span className="w-12 shrink-0 text-[#858585]">Set {n + 1}</span><span className="font-mono tabular-nums">{formatSharedSet(set, unit)}</span></li>
              )}</ol>}
            </li>
          )}</ul> : <p className="text-sm text-[#a8a29e]">No exercises recorded.</p>}
        </>}
    </div>
  </FullScreenDialog>
}
