import { PostActions } from '../components/feed/PostActions'
import { SharedWorkoutView } from '../components/feed/SharedWorkoutView'
import { useEffect, useState } from 'react'
import { ArrowUpRight, ChevronRight, Dumbbell, Smartphone, Trash2, UsersRound } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { format } from 'date-fns'
import { useAuth } from '../auth/AuthProvider'
import { PageHeader } from '../components/layout/PageHeader'
import { ConfirmDialog } from '../components/shared/ConfirmDialog'
import { Button } from '../components/shared/Button'
import { NotificationsButton } from '../components/feed/NotificationsButton'
import { BetaPost } from '../components/feed/BetaPost'
import { AddFriends } from '../components/shell/social'
import { Wordmark } from '../components/shared/Wordmark'
import { Avatar } from '../components/avatar/Avatar'
import { formatWorkoutTime } from '../lib/workoutSummary'
import { editPostCaption, loadWorkoutPosts, removeWorkoutPost, WORKOUT_POSTS_CHANGED, type WorkoutPost } from '../lib/workoutFeed'
import { feedNeedsRefresh, readFeedCache, saveFeedCache } from '../lib/feedCache'
import { getDeviceShape } from '../lib/deviceShape'
import { homeScreenContext, suggestsHomeScreenApp } from '../lib/homeScreen'
import type { PendingJoinOutcome } from '../lib/friends'

const example: WorkoutPost = {
  author_id: 'demo',
  session_id: 'demo-upper-a',
  author_name: 'Alex',
  title: 'Upper A',
  caption: 'Bench felt strong today. We kept each other honest on the last set.',
  duration_seconds: 53 * 60,
  created_at: new Date().toISOString(),
  worked_out_with: '',
  tagged_friends: [{ id: 'demo-sam', name: 'Sam' }],
}

export function MiniFeed() {
  const { user } = useAuth()
  return <section aria-label="Mini feed" className="min-w-0">
    <div className="flex items-center justify-between border-b border-[#292929]">
      <h2 className="text-sm font-semibold">Recent workouts</h2>
      <Link to="/" className="inline-flex min-h-11 items-center text-xs text-[#e39479]">View feed</Link>
    </div>
    {user ? <FriendsFeed key={user.id} userId={user.id} compact />
      : import.meta.env.VITE_DEMO_DATA === 'true' ? <MiniPost post={example} />
      : <FeedNotice>Connect your account to see shared workouts.</FeedNotice>}
  </section>
}

function MiniPost({ post }: { post: WorkoutPost }) {
  const [open, setOpen] = useState(false)
  return <article className="flex items-center gap-2 border-b border-[#252525] py-3">
    <Link aria-label={post.author_name + ' profile'} to={`/athletes/${post.author_id}`}><Avatar accountId={post.author_id} size={30} /></Link>
    <div className="min-w-0 grid justify-items-start">
      <Link className="truncate text-xs text-[#a8a29e] hover:underline" to={`/athletes/${post.author_id}`}>{post.author_name}</Link>
      <button className="wrap-anywhere text-left text-sm font-medium hover:underline" onClick={() => setOpen(true)}>{post.title}</button>
    </div>
    {open && <SharedWorkoutView post={post} onClose={() => setOpen(false)} />}
  </article>
}

export function Feed() {
  const { user } = useAuth()
  return (
    <div className="min-h-svh">
      {user ? (
        <FriendsFeed key={user.id} userId={user.id}
          homeScreenApp={suggestsHomeScreenApp(homeScreenContext(user.user_metadata, getDeviceShape().standalone))} />
      ) : (
        <>
          <FeedHeader />
          <div className="pb-tabbar">
            <BetaPost />
            {import.meta.env.VITE_DEMO_DATA === 'true' ? (
              <ExamplePost />
            ) : <FeedNotice>Connect your account to add friends and share workouts.</FeedNotice>}
          </div>
        </>
      )}
    </div>
  )
}

function ExamplePost() {
  const [post, setPost] = useState<WorkoutPost | null>(example)
  const [confirm, setConfirm] = useState(false)
  if (!post) return <FeedNotice>No shared workouts yet.</FeedNotice>
  return <>
    <p className="px-4 pt-4 text-xs font-medium text-[#949494]">Example workout post</p>
    <WorkoutPostRow post={post} onSave={async caption => setPost({ ...post, caption })} onRemove={() => setConfirm(true)} />
    {confirm && <RemovePostDialog onConfirm={() => setPost(null)} onCancel={() => setConfirm(false)} />}
  </>
}

function RemovePostDialog({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  return <ConfirmDialog icon={<Trash2 size={18} aria-hidden />} title="Delete this post?" confirmLabel="Delete" danger
    onConfirm={onConfirm} onCancel={onCancel}>
    Your workout will stay in Past Activities.
  </ConfirmDialog>
}

function FriendsFeed({ userId, homeScreenApp = false, compact = false }: { userId: string; homeScreenApp?: boolean; compact?: boolean }) {
  const [cached] = useState(() => readFeedCache(userId))
  const [revision, setRevision] = useState(() => (feedNeedsRefresh(cached, Date.now()) ? 1 : 0))
  const [result, setResult] = useState<{ revision: number; posts: WorkoutPost[] | null; failed: boolean } | undefined>(
    () => cached ? { revision: 0, posts: cached.posts, failed: false } : undefined,
  )
  const [selectedPost, setSelectedPost] = useState<WorkoutPost>()
  const [removeError, setRemoveError] = useState('')
  const location = useLocation()
  const join = (location.state as { join?: PendingJoinOutcome } | null)?.join
  const loading = result?.revision !== revision

  function refresh() {
    setRevision((n) => n + 1)
  }

  useEffect(() => {
    const refreshPosts = () => setRevision((n) => n + 1)
    const refreshIfStale = () => {
      if (document.visibilityState === 'visible' && feedNeedsRefresh(readFeedCache(userId), Date.now())) refreshPosts()
    }
    window.addEventListener(WORKOUT_POSTS_CHANGED, refreshPosts)
    document.addEventListener('visibilitychange', refreshIfStale)
    return () => {
      window.removeEventListener(WORKOUT_POSTS_CHANGED, refreshPosts)
      document.removeEventListener('visibilitychange', refreshIfStale)
    }
  }, [userId])

  useEffect(() => {
    if (revision === 0) return
    const request = new AbortController()
    void loadWorkoutPosts(request.signal).then(
      (posts) => {
        if (request.signal.aborted) return
        saveFeedCache({ userId, fetchedAt: Date.now(), posts })
        setResult({ revision, posts, failed: false })
      },
      () => {
        if (!request.signal.aborted) setResult((prev) => ({ revision, posts: prev?.posts ?? null, failed: true }))
      },
    )
    return () => request.abort()
  }, [revision, userId])

  function updatePost(post: WorkoutPost, caption?: string) {
    const posts = result?.posts?.flatMap(item => {
      if (item.author_id !== post.author_id || item.session_id !== post.session_id) return [item]
      return caption === undefined ? [] : [{ ...item, caption }]
    })
    if (posts) {
      saveFeedCache({ userId, fetchedAt: 0, posts })
      setResult({ revision, posts, failed: false })
    }
    window.dispatchEvent(new Event(WORKOUT_POSTS_CHANGED))
  }

  async function remove(post: WorkoutPost) {
    setSelectedPost(undefined)
    setRemoveError('')
    try {
      await removeWorkoutPost(post)
      updatePost(post)
    } catch {
      setRemoveError('Could not remove this post. Please try again.')
    }
  }

  if (compact) return <div aria-busy={loading}>
    {!result && <FeedNotice>Loading workouts…</FeedNotice>}
    {result?.failed && <button type="button" className="min-h-11 text-xs underline" onClick={refresh}>Could not refresh. Try again</button>}
    {result?.posts?.length === 0 && <FeedNotice>No shared workouts yet.</FeedNotice>}
    {result?.posts?.slice(0, 3).map(post => <MiniPost key={post.author_id + '/' + post.session_id} post={post} />)}
  </div>

  return (
    <>
      <FeedHeader />
      <div className="pb-tabbar">
        <p role="status" className="px-4 pt-3 text-sm text-[#a8a29e] empty:hidden">
          {join && (('joined' in join
            ? `You and ${join.joined} are now friends.`
            : 'That invite link no longer works. Ask your friend to send theirs again.'))}
        </p>
        {homeScreenApp && join && 'joined' in join && (
          <div className="mx-4 mt-3 flex items-start gap-3 rounded-xl border border-[#d97756]/30 bg-[#d97756]/10 px-3 py-3">
            <Smartphone size={18} className="mt-0.5 shrink-0 text-[#efa78d]" aria-hidden />
            <p className="text-sm leading-relaxed text-[#f5f5f0]">
              You've added Coach Clawde to your Home Screen. To keep using it, open it from there. {join.joined} is in your friends there too.
            </p>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-x-3 border-b border-[#252525] px-4 py-1">
          <h2 className="text-sm font-semibold text-[#f5f5f0]">Workout activity</h2>
          <Link to="/you/past-activities" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-[#e39479] hover:underline">
            Share a workout <ArrowUpRight size={14} aria-hidden />
          </Link>
        </div>
        <p role="alert" className="px-4 pt-3 text-sm text-red-400 empty:hidden">{removeError}</p>
        <section aria-label="Workout posts" aria-busy={loading}>
          <BetaPost />
          {!result && <p role="status" className="px-4 pt-4 text-sm text-[#949494]">Loading workouts…</p>}
          {result?.failed && result.posts && (
            <p role="alert" className="px-4 pt-3 text-xs text-[#a8a29e]">
              Could not refresh. Showing the workouts saved on this device.
            </p>
          )}
          {result?.posts === null && (
            <FeedNotice>
              <p role="alert">Could not load workouts.</p>
              <Button variant="secondary" size="sm" disabled={loading} onClick={refresh}>Try again</Button>
            </FeedNotice>
          )}
          {result?.posts?.length === 0 && <FeedNotice>Workouts you and your friends share will show up here.</FeedNotice>}
          {result?.posts?.map((post) => (
            <WorkoutPostRow key={post.author_id + '/' + post.session_id} post={post}
              onSave={async caption => {
                await editPostCaption(post, caption)
                updatePost(post, caption)
              }}
              onRemove={post.author_id === userId ? () => setSelectedPost(post) : undefined} />
          ))}
        </section>
      </div>
      {selectedPost && (
        <RemovePostDialog onConfirm={() => void remove(selectedPost)} onCancel={() => setSelectedPost(undefined)} />
      )}
    </>
  )
}

function FeedHeader() {
  return (
    <div className="@3xl/app:hidden"><PageHeader title="CoachClawde" titleContent={<Wordmark />} right={
      <div className="flex items-center gap-2 @3xl/app:hidden">
        <AddFriends />
        <NotificationsButton />
      </div>
    } /></div>
  )
}

function FeedNotice({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 px-4 py-5 text-sm text-[#a8a29e]">
      {children}
    </div>
  )
}

function WorkoutPostRow({ post, onRemove, onSave }: { post: WorkoutPost; onRemove?: () => void; onSave?: (caption: string) => Promise<void> }) {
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
