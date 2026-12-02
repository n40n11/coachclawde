import { useEffect, useState } from 'react'
import { Dumbbell, List, RefreshCw, Trash2, UsersRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { format } from 'date-fns'
import { useAuth } from '../auth/AuthProvider'
import { PageHeader } from '../components/layout/PageHeader'
import { ConfirmDialog } from '../components/shared/ConfirmDialog'
import { Button } from '../components/shared/Button'
import { Card, CardSection } from '../components/shared/Card'
import { FriendsSheet } from '../components/feed/FriendsSheet'
import { formatWorkoutTime } from '../lib/workoutSummary'
import { loadWorkoutPosts, removeWorkoutPost, type WorkoutPost } from '../lib/workoutFeed'

const example: WorkoutPost = {
  author_id: 'demo',
  session_id: 'demo-upper-a',
  author_name: 'Alex',
  title: 'Upper A',
  caption: 'I realised while I was working out that the weights are in lbs in the US.',
  duration_seconds: 53 * 60,
  created_at: new Date().toISOString(),
}

export function Feed() {
  const { user } = useAuth()
  return (
    <div className="min-h-svh">
      {user ? <FriendsFeed key={user.id} userId={user.id} /> : (
        <>
          <PageHeader title="Feed" />
          <div className="px-4 pt-4 pb-tabbar">
            {import.meta.env.VITE_DEMO_DATA === 'true' ? (
              <>
                <p className="mb-3 text-sm text-[#949494]">Example workout post</p>
                <PostCard post={example} />
              </>
            ) : <FeedNotice>Friends and workout sharing are available with a connected account.</FeedNotice>}
          </div>
        </>
      )}
    </div>
  )
}

function FriendsFeed({ userId }: { userId: string }) {
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<{ revision: number; posts: WorkoutPost[] | null }>()
  const [friendsOpen, setFriendsOpen] = useState(false)
  const [selectedPost, setSelectedPost] = useState<WorkoutPost>()
  const [removeError, setRemoveError] = useState('')
  const current = result?.revision === revision ? result : undefined
  const refresh = () => setRevision((n) => n + 1)

  useEffect(() => {
    const request = new AbortController()
    void loadWorkoutPosts(request.signal).then(
      (posts) => { if (!request.signal.aborted) setResult({ revision, posts }) },
      () => { if (!request.signal.aborted) setResult({ revision, posts: null }) },
    )
    return () => request.abort()
  }, [revision])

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
      <PageHeader
        title="Feed"
        right={
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" className="size-11" aria-label="Refresh feed" disabled={!current} onClick={refresh}>
              <RefreshCw size={16} aria-hidden />
            </Button>
            <Button variant="secondary" size="sm" className="min-h-11" onClick={() => setFriendsOpen(true)}>
              <UsersRound size={16} aria-hidden /> Friends
            </Button>
          </div>
        }
      />
      <div className="flex flex-col gap-3 px-4 pt-4 pb-tabbar">
        <Link to="/you/past-activities" className="min-h-11 self-start inline-flex items-center gap-2 text-sm font-semibold text-[#d97756] hover:underline">
          <Dumbbell size={16} aria-hidden /> Share a workout
        </Link>
        <div role="status" className="empty:hidden text-sm text-[#949494]">
          {!current && 'Loading workouts…'}
        </div>
        <div role="alert" className="text-sm text-red-400 empty:hidden">{removeError}</div>
        {current?.posts === null && (
          <FeedNotice>
            <p role="alert">Could not load workouts.</p>
            <Button variant="secondary" size="sm" onClick={refresh}>Try again</Button>
          </FeedNotice>
        )}
        {current?.posts?.length === 0 && (
          <FeedNotice>Workouts you and your friends share will show up here.</FeedNotice>
        )}
        {current?.posts?.map((post) => (
          <PostCard key={`${post.author_id}/${post.session_id}`} post={post}
            onRemove={post.author_id === userId ? () => setSelectedPost(post) : undefined} />
        ))}
      </div>
      {friendsOpen && <FriendsSheet userId={userId} onClose={() => setFriendsOpen(false)} onChange={refresh} />}
      {selectedPost && (
        <ConfirmDialog icon={<Trash2 size={18} aria-hidden />} title="Remove this post?" confirmLabel="Remove" danger
          onConfirm={() => void remove(selectedPost)} onCancel={() => setSelectedPost(undefined)}>
          Your workout will stay in Past Activities.
        </ConfirmDialog>
      )}
    </>
  )
}

function FeedNotice({ children }: { children: React.ReactNode }) {
  return (
    <Card>
      <CardSection className="flex flex-col items-start gap-3 text-sm text-[#a8a29e]">
        <List size={22} className="text-[#d97756]" aria-hidden />
        {children}
      </CardSection>
    </Card>
  )
}

function PostCard({ post, onRemove }: { post: WorkoutPost; onRemove?: () => void }) {
  return (
    <article>
      <Card>
        <CardSection className="flex gap-3">
          <div aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-[#d97756]/15 font-semibold text-[#d97756]">
            {Array.from(post.author_name)[0]?.toLocaleUpperCase()}
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="wrap-anywhere text-sm font-semibold text-[#f5f5f0]">{post.author_name}</h2>
                <time dateTime={post.created_at} className="text-xs text-[#949494]">{format(new Date(post.created_at), 'MMM d, yyyy')}</time>
              </div>
              {onRemove && (
                <button type="button" aria-label="Remove post" onClick={onRemove}
                  className="relative hit-target grid size-9 shrink-0 place-items-center rounded-xl text-[#949494] hover:bg-[#222] hover:text-[#f5f5f0]">
                  <Trash2 size={16} aria-hidden />
                </button>
              )}
            </div>
            {post.caption && <p className="whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed text-[#f5f5f0]">{post.caption}</p>}
            <div className="flex gap-3 rounded-xl border border-[#2a2a2a] bg-[#111] p-3">
              <Dumbbell size={18} className="mt-0.5 shrink-0 text-[#d97756]" aria-hidden />
              <div className="min-w-0">
                <p className="wrap-anywhere text-sm font-semibold text-[#f5f5f0]">{post.title}</p>
                <p className="text-xs text-[#949494]">
                  {post.duration_seconds === null ? 'Completed workout' : `${formatWorkoutTime(post.duration_seconds)} workout`}
                </p>
              </div>
            </div>
          </div>
        </CardSection>
      </Card>
    </article>
  )
}
