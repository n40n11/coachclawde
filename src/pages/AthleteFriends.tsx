import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Avatar } from '../components/avatar/Avatar'
import { PageHeader } from '../components/layout/PageHeader'
import { loadAthleteFriends, type AthleteSummary } from '../lib/friends'
import { DEMO_ATHLETES, demoAthleteProfile } from '../lib/demoAthletes'
import { markMutualFriends } from '../lib/athleteProfile'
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
  const rows = friends && mine && markMutualFriends(friends, mine, userId)
  return <>
    <PageHeader title={name ? `${name}'s friends` : 'Friends'}
      onBack={() => location.key === 'default' ? navigate(`/athletes/${id}`) : navigate(-1)} />
    <div className="mx-auto max-w-xl px-4 py-4 pb-tabbar">
      {error && <p role="alert">{error}</p>}
      {!rows && !error && <p role="status">Loading friends…</p>}
      {rows?.length === 0 && <p>No friends yet.</p>}
      {!!rows?.length && <ul className="divide-y divide-[#292929]">{rows.map(friend =>
        <li key={friend.id}>
          <Link className="flex min-h-11 items-center gap-3 py-2" to={`/athletes/${friend.id}`}>
            <Avatar accountId={friend.id} size={32} />
            <span className="min-w-0 wrap-anywhere">{friend.name}</span>
            {friend.you && <span className="text-sm text-[#949494]">You</span>}
            {friend.mutual && <span className="text-sm text-[#949494]">Mutual</span>}
          </Link>
        </li>
      )}</ul>}
    </div>
  </>
}
