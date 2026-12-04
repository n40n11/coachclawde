import { useState } from 'react'
import { ChevronRight, Dumbbell, UsersRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { format } from 'date-fns'
import { Avatar } from '../avatar/Avatar'
import { PostActions } from './PostActions'
import { SharedWorkoutView } from './SharedWorkoutView'
import { formatWorkoutTime } from '../../lib/workoutSummary'
import type { PostChanges, WorkoutPost } from '../../lib/workoutFeed'

export function WorkoutPostRow({ post, onRemove, onSave }: { post: WorkoutPost; onRemove?: () => void; onSave?: (changes: PostChanges) => Promise<void> }) {
  const [open, setOpen] = useState(false)
  const profile = `/athletes/${post.author_id}`
  return (
    <article className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-3 border-b border-[#252525] px-4 py-4">
      <Link className="self-start" to={profile} aria-label={post.author_name + ' profile'}><Avatar accountId={post.author_id} size={44} /></Link>
      <div className="min-w-0 space-y-2.5">
        <header className="flex min-h-5 items-start justify-between gap-2">
          <h3 className="wrap-anywhere text-sm font-semibold text-[#f5f5f0]"><Link className="hover:underline" to={profile}>{post.author_name}</Link></h3>
          <div className="flex shrink-0 items-center gap-2">
            <time dateTime={post.created_at} className="text-xs text-[#949494]">{format(new Date(post.created_at), 'MMM d, yyyy')}</time>
            {onRemove && onSave && <PostActions post={post} onDelete={onRemove} onSave={onSave} />}
          </div>
        </header>
        {post.caption && <p className="whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed text-[#f5f5f0]">{post.caption}</p>}
        <button onClick={() => setOpen(true)} className="flex w-full text-left items-center gap-2.5 rounded-xl border border-[#292522] bg-[#151312] px-3 py-2">
          <Dumbbell size={17} className="shrink-0 text-[#efa78d]" aria-hidden />
          <div className="min-w-0">
            <p className="wrap-anywhere text-sm font-semibold text-[#f5f5f0]">{post.title}</p>
            <p className="text-xs text-[#949494]">
              {post.duration_seconds === null ? 'Completed workout' : formatWorkoutTime(post.duration_seconds)}
            </p>
          </div>
          <ChevronRight size={16} aria-hidden className="ml-auto shrink-0 text-[#949494]" />
        </button>
        {open && <SharedWorkoutView post={post} onClose={() => setOpen(false)} />}
        {(post.tagged_friends.length > 0 || post.worked_out_with) && (
          <p className="flex items-start gap-2 wrap-anywhere text-xs leading-relaxed text-[#a8a29e]">
            <UsersRound size={15} className="mt-0.5 shrink-0 text-[#efa78d]" aria-hidden />
            <span>Worked out with <strong className="font-medium text-[#f5f5f0]">{post.tagged_friends.map((friend, index) =>
              <span key={friend.id}>{index > 0 && ', '}<Link className="hover:underline" to={`/athletes/${friend.id}`}>{friend.name}</Link></span>
            )}{post.worked_out_with && (post.tagged_friends.length ? ', ' : '') + post.worked_out_with}</strong></span>
          </p>
        )}
      </div>
    </article>
  )
}
