import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Avatar } from '../components/avatar/Avatar'
import { PageHeader } from '../components/layout/PageHeader'
import { loadAthleteFriends, type AthleteSummary } from '../lib/friends'
import { DEMO_ATHLETES, demoAthleteProfile } from '../lib/demoAthletes'
import { splitFriends } from '../lib/athleteProfile'
import { useSocialList } from '../hooks/useSocialList'

export function AthleteFriends() {
  const { id = '' } = useParams()
  const { user } = useAuth()
  return <FriendsOf key={[user?.id, id].join('/')} id={id} userId={user?.id} />
}

function FriendsOf({ id, userId }: { id: string; userId?: string }) {
  const [friends, setFriends] = useState<AthleteSummary[]>()
  const [error, setError] = useState('')
  const { rows: ownFriends, failed } = useSocialList('friends', userId)
  const navigate = useNavigate()
  const location = useLocation()
  const name = (location.state as { name?: string } | null)?.name
  const demo = import.meta.env.VITE_DEMO_DATA === 'true' && !!demoAthleteProfile(id)
  useEffect(() => {
    let active = true
    const request = demo
      ? Promise.resolve([id === 'demo' ? { id: 'demo-sam', name: 'Sam' } : { id: 'demo', name: 'Alex' }])
      : loadAthleteFriends(id)
    void request.then(value => { if (active) setFriends(value) },
      () => { if (active) setError('Could not load these friends.') })
    return () => { active = false }
  }, [id, demo])
  const mine = demo ? DEMO_ATHLETES : ownFriends ?? (userId && !failed ? undefined : [])
  const groups = friends && mine && splitFriends(friends, mine, userId)
  return <>
    <PageHeader title={name ? `${name}'s friends` : 'Friends'}
      onBack={() => location.key === 'default' ? navigate(`/athletes/${id}`) : navigate(-1)} />
    <div className="mx-auto max-w-xl px-4 py-4 pb-tabbar">
      {error && <p role="alert">{error}</p>}
      {!groups && !error && <p role="status">Loading friends…</p>}
      {groups && !groups.mutual.length && !groups.others.length && <p>No friends yet.</p>}
      {groups && <>
        <FriendGroup title="Mutual friends" friends={groups.mutual} />
        <FriendGroup title={groups.mutual.length ? 'Other friends' : 'Friends'} friends={groups.others} />
      </>}
    </div>
  </>
}

function FriendGroup({ title, friends }: { title: string; friends: AthleteSummary[] }) {
  if (!friends.length) return null
  return <section aria-label={title} className="mb-6">
    <h2 className="border-b border-[#292929] pb-2 text-sm font-semibold text-[#a8a29e]">{title} · {friends.length}</h2>
    <ul className="divide-y divide-[#292929]">{friends.map(friend =>
      <li key={friend.id}>
        <Link className="flex min-h-11 items-center gap-3 py-2" to={`/athletes/${friend.id}`}>
          <Avatar accountId={friend.id} size={32} />{friend.name}
        </Link>
      </li>
    )}</ul>
  </section>
}
