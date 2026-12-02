import { useEffect, useState } from 'react'
import { UsersRound } from 'lucide-react'
import { loadFriends, WORKOUT_COMPANION_LIMIT } from '../../lib/workoutFeed'
import type { WorkoutCompanions } from '../../types'

export function WorkoutCompanionPicker({ userId, value, onChange }: {
  userId?: string
  value: WorkoutCompanions
  onChange: (value: WorkoutCompanions) => void
}) {
  const [open, setOpen] = useState(() => value.friends.length > 0 || !!value.others)
  const [result, setResult] = useState<WorkoutCompanions['friends'] | null>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!open || !userId) return
    let active = true
    void loadFriends().then(
      (rows) => {
        if (active) setResult(rows.map(({ user_a, user_b, name_a, name_b }) =>
          user_a === userId ? { id: user_b, name: name_b } : { id: user_a, name: name_a },
        ).sort((a, b) => a.name.localeCompare(b.name)))
      },
      () => { if (active) setResult(null) },
    )
    return () => { active = false }
  }, [open, userId, attempt])

  const options = [...(result ?? []), ...value.friends.filter(({ id }) => !result?.some((friend) => friend.id === id))]

  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="flex min-h-11 items-center gap-2 text-sm font-semibold text-[#f5f5f0] hover:text-[#e07f5e]">
        <UsersRound size={17} aria-hidden /> Worked out with
        {value.friends.length > 0 && <span className="text-[#a8a29e]">({value.friends.length})</span>}
      </button>
      {open && (
        <div className="space-y-2 pb-2">
          {userId && result === undefined && <p role="status" className="text-sm text-[#949494]">Loading friends…</p>}
          {result === null && (
            <div className="text-sm text-[#a8a29e]">
              Could not load friends.{' '}
              <button type="button" className="min-h-11 underline" onClick={() => { setResult(undefined); setAttempt(attempt + 1) }}>Retry</button>
            </div>
          )}
          {result?.length === 0 && <p className="text-sm text-[#a8a29e]">Add friends from Home to tag them.</p>}
          {options.length > 0 && (
            <fieldset className="flex max-h-44 flex-wrap gap-2 overflow-y-auto">
              <legend className="sr-only">Tag friends</legend>
              {options.map((friend) => (
                <label key={friend.id} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#333] px-3 text-sm text-[#f5f5f0]">
                  <input type="checkbox" checked={value.friends.some(({ id }) => id === friend.id)}
                    className="size-4 accent-[#e07f5e]"
                    onChange={(e) => onChange({
                      ...value,
                      friends: e.target.checked ? [...value.friends, friend] : value.friends.filter(({ id }) => id !== friend.id),
                    })} />
                  <span className="wrap-anywhere">{friend.name}</span>
                </label>
              ))}
            </fieldset>
          )}
          <label className="flex flex-col gap-1.5 text-sm text-[#a8a29e]">
            {userId ? 'Anyone else? (optional)' : 'Names (optional)'}
            <input value={value.others} maxLength={WORKOUT_COMPANION_LIMIT}
              onChange={(e) => onChange({ ...value, others: e.target.value })}
              className="w-full rounded-xl border border-[#66615c] bg-[#121211] px-3 py-2.5 text-base text-[#f5f5f0]" />
          </label>
        </div>
      )}
    </div>
  )
}
