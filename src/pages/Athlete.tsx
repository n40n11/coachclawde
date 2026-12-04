import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ChevronRight, Lock } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { Avatar } from '../components/avatar/Avatar'
import { PageHeader } from '../components/layout/PageHeader'
import { Button } from '../components/shared/Button'
import { WorkoutPostRow } from '../components/feed/WorkoutPostRow'
import {
  cancelFriendRequest, findAthletes, loadAthleteProfile, requestByUsername, requestFriend, respondFriendRequest,
  type AthleteProfile, type AthleteSearchResult,
} from '../lib/friends'
import { DEMO_POST, demoAthleteProfile, friendCountShown } from '../lib/demoAthletes'
import { countLabel, friendsLabel, profileAction, showsActivity } from '../lib/athleteProfile'
import { friendsChanged } from '../lib/socialCache'
import { loadWorkoutPosts, type WorkoutPost } from '../lib/workoutFeed'
import { useSocialList } from '../hooks/useSocialList'

type Relation = AthleteProfile['relation']
const demoMode = import.meta.env.VITE_DEMO_DATA === 'true'

export function AthletePage() {
  const { id } = useParams()
  const { user } = useAuth()
  const username = new URLSearchParams(useLocation().search).get('username')
  return <Athlete key={[user?.id, id, username].join('/')} id={id ?? ''} username={username} userId={user?.id} />
}

function Athlete({ id, username, userId }: { id: string; username: string | null; userId?: string }) {
  const [profile, setProfile] = useState<AthleteProfile | null>()
  const [discovered, setDiscovered] = useState<AthleteSearchResult>()
  const [relation, setRelation] = useState<Relation>()
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  const { rows: ownFriends } = useSocialList('friends', userId)
  const demo = demoMode && !!demoAthleteProfile(id)
  useEffect(() => {
    let active = true
    const request = demo
      ? Promise.resolve<AthleteProfile>(demoAthleteProfile(id)!)
      : loadAthleteProfile(id).then(async value => {
        if (!value && username) {
          const matches = await findAthletes(username)
          if (active) setDiscovered(matches.find(athlete => athlete.id === id && athlete.username === username))
        }
        return value
      })
    void request.then(value => { if (active) setProfile(value) },
      () => { if (active) setError('Could not load this profile.') })
    return () => { active = false }
  }, [id, demo, username])
  const current = relation ?? profile?.relation ?? discovered?.relation
  const name = profile?.name ?? discovered?.name
  const friendCount = profile && friendCountShown(profile, ownFriends)
  const friendsText = profile && friendsLabel(friendCount!, profile.mutual_friend_count)
  return <>
    <PageHeader title="Athlete profile" onBack={() => location.key === 'default' ? navigate('/') : navigate(-1)} />
    <div className="space-y-4 p-4 pb-tabbar">
      {error && <p role="alert">{error}</p>}
      {profile === undefined && !error && <p role="status">Loading profile…</p>}
      {profile === null && !discovered && <p>This profile is unavailable.</p>}
      {name && <>
        <div className="flex items-center gap-3">
          <Avatar accountId={id} size={64} />
          <div className="min-w-0">
            <h2 className="wrap-anywhere text-lg font-semibold">{name}</h2>
            {discovered && <p className="text-sm text-[#a8a29e]">@{discovered.username}</p>}
          </div>
        </div>
        {profile && <div className="grid grid-cols-2 gap-2">
          <p className="flex min-h-12 items-center rounded-xl border border-[#292929] px-3 text-sm font-medium">
            {countLabel(profile.workout_count, 'workout')}
          </p>
          {showsActivity(current)
            ? <Link to={current === 'self' ? '/you/friends' : `/athletes/${id}/friends`} state={{ name }}
              className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-[#292929] px-3 text-sm font-medium text-[#e39479] hover:bg-[#1c1c1c]">
              {friendsText}<ChevronRight size={16} aria-hidden className="shrink-0" />
            </Link>
            : <p className="flex min-h-12 items-center rounded-xl border border-[#292929] px-3 text-sm font-medium">{friendsText}</p>}
        </div>}
        <FriendAction id={id} userId={userId} relation={current} demo={demo} discovered={discovered}
          onChange={setRelation} />
        <section aria-labelledby="activities-heading" className="-mx-4 border-t border-[#252525]">
          <h2 id="activities-heading" className="px-4 pt-4 text-sm font-semibold">Activities</h2>
          {showsActivity(current)
            ? <ProfilePosts id={id} demo={demo} self={current === 'self'} />
            : <HiddenActivities name={name} />}
        </section>
      </>}
    </div>
  </>
}

function FriendAction({ id, userId, relation, demo, discovered, onChange }: {
  id: string; userId?: string; relation?: Relation; demo: boolean; discovered?: AthleteSearchResult; onChange: (relation: Relation) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const action = profileAction(relation)
  async function run(next: Relation, change: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      if (!demo) await change()
      onChange(next)
      if (next === 'friend' && userId) friendsChanged({ userId, sender: id })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update this friendship. Please try again.')
    } finally { setBusy(false) }
  }
  if (!action || (!userId && !demo)) return null
  return <div className="flex flex-wrap items-center gap-2">
    {action === 'add' && <Button size="sm" loading={busy}
      onClick={() => void run('requested', () => discovered ? requestByUsername(discovered) : requestFriend(id))}>Add friend</Button>}
    {action === 'requested' && <>
      <span className="text-sm text-[#a8a29e]">Friend request sent</span>
      <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run('none', () => cancelFriendRequest(id))}>Cancel request</Button>
    </>}
    {action === 'respond' && <>
      <Button size="sm" disabled={busy} onClick={() => void run('friend', () => respondFriendRequest(id, true))}>Accept request</Button>
      <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run('none', () => respondFriendRequest(id, false))}>Decline</Button>
    </>}
    <p role="alert" className="w-full text-sm text-red-400 empty:hidden">{error}</p>
  </div>
}

function ProfilePosts({ id, demo, self }: { id: string; demo: boolean; self: boolean }) {
  const [posts, setPosts] = useState<WorkoutPost[] | null>()
  useEffect(() => {
    const request = new AbortController()
    const load = demo ? Promise.resolve(id === DEMO_POST.author_id ? [DEMO_POST] : []) : loadWorkoutPosts(request.signal, id)
    void load.then(value => { if (!request.signal.aborted) setPosts(value) },
      () => { if (!request.signal.aborted) setPosts(null) })
    return () => request.abort()
  }, [id, demo])
  if (posts === undefined) return <p role="status" className="px-4 py-4 text-sm text-[#949494]">Loading activities…</p>
  if (posts === null) return <p role="alert" className="px-4 py-4 text-sm text-[#a8a29e]">Could not load activities.</p>
  if (!posts.length) return <p className="px-4 py-4 text-sm text-[#a8a29e]">
    {self ? 'Workouts you share will show up here.' : 'No shared workouts yet.'}
  </p>
  return <div>{posts.map(post => <WorkoutPostRow key={post.session_id} post={post} />)}</div>
}

function HiddenActivities({ name }: { name: string }) {
  return <div className="relative px-4 py-4">
    <div aria-hidden className="space-y-3 opacity-40 blur-[2px]">
      {[0, 1].map(row => <div key={row} className="flex gap-3">
        <div className="size-11 shrink-0 rounded-full bg-[#2a2a2a]" />
        <div className="flex-1 space-y-2 pt-1">
          <div className="h-3 w-1/3 rounded bg-[#2a2a2a]" />
          <div className="h-12 rounded-xl bg-[#1c1c1c]" />
        </div>
      </div>)}
    </div>
    <div className="absolute inset-0 grid place-items-center px-6 text-center">
      <div className="space-y-1">
        <Lock size={20} aria-hidden className="mx-auto text-[#efa78d]" />
        <p className="text-sm font-semibold">{name}'s activities are hidden</p>
        <p className="text-sm text-[#a8a29e]">Become friends to see their workouts.</p>
      </div>
    </div>
  </div>
}
