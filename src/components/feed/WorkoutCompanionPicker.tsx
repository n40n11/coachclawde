import { useState } from 'react'
import { UsersRound } from 'lucide-react'
import { useSocialList } from '../../hooks/useSocialList'
import { useInviteLink } from '../../hooks/useInviteLink'
import type { WorkoutCompanions } from '../../types'

export function WorkoutCompanionPicker({ userId, value, onChange }: {
  userId?: string
  value: WorkoutCompanions
  onChange: (value: WorkoutCompanions) => void
}) {
  const [open, setOpen] = useState(() => value.friends.length > 0 || !!value.others)
  const { rows: result, failed, retry } = useSocialList('friends', open ? userId : undefined)
  const { invite, notice } = useInviteLink(open ? userId : undefined)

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
          {userId && !failed && result === undefined && <p role="status" className="text-sm text-[#949494]">Loading friends…</p>}
          {failed && (
            <div className="text-sm text-[#a8a29e]">
              Could not load friends.{' '}
              <button type="button" className="min-h-11 underline" onClick={retry}>Retry</button>
            </div>
          )}
          {result?.length === 0 && <p className="text-sm text-[#a8a29e]">Invite a friend to tag them on a workout.</p>}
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
          <button type="button" onClick={() => void invite()} className="min-h-11 text-sm font-semibold text-[#e39479]">
            Invite a workout partner
          </button>
          <p role="status" className="empty:hidden text-sm text-[#a8a29e]">{notice}</p>
        </div>
      )}
    </div>
  )
}
