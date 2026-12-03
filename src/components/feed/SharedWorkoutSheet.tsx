import { useEffect, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { BottomSheet, SheetCloseButton } from '../shared/BottomSheet'
import { loadSharedWorkout, type SharedWorkout, type WorkoutPost } from '../../lib/workoutFeed'
import { formatWorkoutTime } from '../../lib/workoutSummary'

export function SharedWorkoutSheet({ post, onClose }: { post: WorkoutPost; onClose: () => void }) {
  const [summary, setSummary] = useState<SharedWorkout | null>()
  const [error, setError] = useState(false)
  useEffect(() => {
    let active = true
    const request = import.meta.env.VITE_DEMO_DATA === 'true' && post.author_id === 'demo'
      ? Promise.resolve({ ...post, date: post.created_at.slice(0, 10), exercises: [{ name: 'Bench press', sets: 3 }] })
      : loadSharedWorkout(post.author_id, post.session_id)
    void request.then(value => { if (active) setSummary(value) }, () => { if (active) setError(true) })
    return () => { active = false }
  }, [post])
  return <BottomSheet label="Workout summary" onClose={onClose}>
    <div className="overflow-y-auto px-5 pt-5 pb-edge">
      <div className="flex justify-between"><h2 className="text-lg font-semibold">{summary?.title ?? 'Workout summary'}</h2><SheetCloseButton onClose={onClose} /></div>
      {error ? <p role="alert">Could not load this workout.</p> : summary === undefined ? <p role="status">Loading workout…</p>
        : summary === null ? <p>This workout is no longer available.</p> : <>
          <p className="pb-3 text-sm text-[#a8a29e]">{format(parseISO(summary.date), 'MMM d, yyyy')}{summary.duration_seconds !== null && ` · ${formatWorkoutTime(summary.duration_seconds)}`}</p>
          {summary.exercises.length ? <ul className="divide-y divide-[#292929]">{summary.exercises.map((exercise, index) =>
            <li key={index} className="flex justify-between gap-3 py-3"><span>{exercise.name}</span><span className="text-[#a8a29e]">{exercise.sets} {exercise.sets === 1 ? 'set' : 'sets'}</span></li>
          )}</ul> : <p className="text-sm text-[#a8a29e]">No exercises recorded.</p>}
        </>}
    </div>
  </BottomSheet>
}
