import { useEffect, useState } from 'react'
import { ArrowUpRight, Dumbbell, Smartphone, RefreshCw, Trash2, UserRoundPlus, UsersRound } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { format } from 'date-fns'
import { useAuth } from '../auth/AuthProvider'
import { PageHeader } from '../components/layout/PageHeader'
import { ConfirmDialog } from '../components/shared/ConfirmDialog'
import { Button } from '../components/shared/Button'
import { FriendsSheet } from '../components/feed/FriendsSheet'
import { formatWorkoutTime } from '../lib/workoutSummary'
import { companionNames, loadWorkoutPosts, removeWorkoutPost, WORKOUT_POSTS_CHANGED, type WorkoutPost } from '../lib/workoutFeed'
import { feedNeedsRefresh, readFeedCache, saveFeedCache } from '../lib/feedCache'
import { getDeviceShape } from '../lib/deviceShape'
import { homeScreenContext, suggestsHomeScreenApp } from '../lib/homeScreen'
import { deviceShareTarget, getFriendLink, inviteShare, inviteUrl, shareInvite, type PendingJoinOutcome } from '../lib/friends'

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

export function Feed() {
  const { user } = useAuth()
  return (
    <div className="min-h-svh">
      {user ? (
        <FriendsFeed key={user.id} userId={user.id}
          homeScreenApp={suggestsHomeScreenApp(homeScreenContext(user.user_metadata, getDeviceShape().standalone))} />
      ) : (
        <>
          <PageHeader title="Home" />
          <div className="pb-tabbar">
            {import.meta.env.VITE_DEMO_DATA === 'true' ? (
              <>
                <FriendPrompt />
                <p className="px-4 pt-4 text-xs font-medium text-[#949494]">Example workout post</p>
                <WorkoutPostRow post={example} />
              </>
            ) : <FeedNotice>Connect your account to add friends and share workouts.</FeedNotice>}
          </div>
        </>
      )}
    </div>
  )
}

function FriendsFeed({ userId, homeScreenApp }: { userId: string; homeScreenApp: boolean }) {
  const [cached] = useState(() => readFeedCache(userId))
  const [revision, setRevision] = useState(() => (feedNeedsRefresh(cached, Date.now()) ? 1 : 0))
  const [result, setResult] = useState<{ revision: number; posts: WorkoutPost[] | null; failed: boolean } | undefined>(
    () => cached ? { revision: 0, posts: cached.posts, failed: false } : undefined,
  )
  const [friendsOpen, setFriendsOpen] = useState(false)
  const [selectedPost, setSelectedPost] = useState<WorkoutPost>()
  const [removeError, setRemoveError] = useState('')
  const [link, setLink] = useState<string>()
  const [notice, setNotice] = useState('')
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

  useEffect(() => {
    let active = true
    void getFriendLink(userId).then((code) => { if (active) setLink(inviteUrl(window.location.origin, code)) }, () => {})
    return () => { active = false }
  }, [userId])

  async function invite() {
    setNotice('')
    if (!link) return setFriendsOpen(true)
    const outcome = await shareInvite(inviteShare(link), deviceShareTarget())
    if (outcome === 'copied') setNotice('Invite copied. Paste it to a friend.')
    if (outcome === 'failed') setFriendsOpen(true)
  }

  async function remove(post: WorkoutPost) {
    setSelectedPost(undefined)
    setRemoveError('')
    try {
      await removeWorkoutPost(post)
      refresh()
    } catch {
      setRemoveError('Could not remove this post. Please try again.')
    }
  }

  return (
    <>
      <PageHeader title="Home" right={
        <Button variant="ghost" size="sm" className="size-11" aria-label="Refresh workouts" disabled={loading} onClick={refresh}>
          <RefreshCw size={17} aria-hidden />
        </Button>
      } />
      <div className="pb-tabbar">
        <FriendPrompt onAdd={() => void invite()} onOpen={() => setFriendsOpen(true)} />
        <p role="status" className="px-4 pt-3 text-sm text-[#a8a29e] empty:hidden">
          {notice || (join && ('joined' in join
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
              onRemove={post.author_id === userId ? () => setSelectedPost(post) : undefined} />
          ))}
        </section>
      </div>
      {friendsOpen && (
        <FriendsSheet userId={userId} link={link} onClose={() => setFriendsOpen(false)} onChange={refresh}
          onReset={(code) => setLink(inviteUrl(window.location.origin, code))} />
      )}
      {selectedPost && (
        <ConfirmDialog icon={<Trash2 size={18} aria-hidden />} title="Remove this post?" confirmLabel="Remove" danger
          onConfirm={() => void remove(selectedPost)} onCancel={() => setSelectedPost(undefined)}>
          Your workout will stay in Past Activities.
        </ConfirmDialog>
      )}
    </>
  )
}

function FriendPrompt({ onAdd, onOpen }: { onAdd?: () => void; onOpen?: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252525] bg-[#121110] px-4 py-4">
      <div className="flex min-w-36 flex-1 items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#d97756]/15 text-[#efa78d]">
          <UsersRound size={19} aria-hidden />
        </span>
        <div>
          <p className="text-sm font-semibold text-[#f5f5f0]">Friends</p>
          <p className="text-xs leading-relaxed text-[#a8a29e]">{onAdd ? "Send your link. Friends see each other's workouts." : 'Connect an account to add friends.'}</p>
        </div>
      </div>
      {onAdd && (
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" className="min-h-11 whitespace-nowrap" onClick={onOpen}>Friends</Button>
          <Button size="sm" className="min-h-11 whitespace-nowrap" onClick={onAdd}>
            <UserRoundPlus size={16} aria-hidden /> Add friends
          </Button>
        </div>
      )}
    </div>
  )
}

function FeedNotice({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 px-4 py-5 text-sm text-[#a8a29e]">
      {children}
    </div>
  )
}

function WorkoutPostRow({ post, onRemove }: { post: WorkoutPost; onRemove?: () => void }) {
  const companions = companionNames({ friends: post.tagged_friends, others: post.worked_out_with })
  return (
    <article className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-3 border-b border-[#252525] px-4 py-4">
      <div aria-hidden className="grid size-11 place-items-center rounded-full border border-[#d97756]/20 bg-[#d97756]/15 text-sm font-bold text-[#efa78d]">
        {Array.from(post.author_name)[0]?.toLocaleUpperCase()}
      </div>
      <div className="min-w-0 space-y-2.5">
        <header className="flex min-h-5 items-start justify-between gap-2">
          <h3 className="wrap-anywhere text-sm font-semibold text-[#f5f5f0]">{post.author_name}</h3>
          <div className="flex shrink-0 items-center gap-2">
            <time dateTime={post.created_at} className="text-xs text-[#949494]">{format(new Date(post.created_at), 'MMM d, yyyy')}</time>
            {onRemove && (
              <button type="button" aria-label="Remove post" onClick={onRemove}
                className="relative hit-target grid size-7 -my-1 place-items-center rounded-lg text-[#949494] hover:bg-[#222] hover:text-[#f5f5f0]">
                <Trash2 size={15} aria-hidden />
              </button>
            )}
          </div>
        </header>
        {post.caption && <p className="whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed text-[#f5f5f0]">{post.caption}</p>}
        <div className="flex items-center gap-2.5 rounded-xl border border-[#292522] bg-[#151312] px-3 py-2">
          <Dumbbell size={17} className="shrink-0 text-[#efa78d]" aria-hidden />
          <div className="min-w-0">
            <p className="wrap-anywhere text-sm font-semibold text-[#f5f5f0]">{post.title}</p>
            <p className="text-xs text-[#949494]">
              {post.duration_seconds === null ? 'Completed workout' : formatWorkoutTime(post.duration_seconds)}
            </p>
          </div>
        </div>
        {companions && (
          <p className="flex items-start gap-2 wrap-anywhere text-xs leading-relaxed text-[#a8a29e]">
            <UsersRound size={15} className="mt-0.5 shrink-0 text-[#efa78d]" aria-hidden />
            <span>Worked out with <strong className="font-medium text-[#f5f5f0]">{companions}</strong></span>
          </p>
        )}
      </div>
    </article>
  )
}
