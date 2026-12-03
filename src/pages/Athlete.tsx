import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Avatar } from '../components/avatar/Avatar'
import { PageHeader } from '../components/layout/PageHeader'
import { loadAthleteProfile, loadAthleteFriends, type AthleteProfile, type AthleteSummary } from '../lib/friends'

export function AthletePage() {
  const { id } = useParams()
  const { user } = useAuth()
  return <Athlete key={user?.id + '/' + id} id={id ?? ''} />
}

function Athlete({ id }: { id: string }) {
  const [profile, setProfile] = useState<AthleteProfile | null>()
  const [friends, setFriends] = useState<AthleteSummary[]>()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  const demoName = import.meta.env.VITE_DEMO_DATA === 'true'
    ? ({ demo: 'Alex', 'demo-sam': 'Sam' } as Record<string, string>)[id] : undefined
  useEffect(() => {
    let active = true
    const request = demoName
      ? Promise.resolve<AthleteProfile>({ id, name: demoName, friend_count: 1, mutual_friend_count: 0, relation: 'friend' })
      : loadAthleteProfile(id)
    void request.then(value => { if (active) setProfile(value) },
      () => { if (active) setError('Could not load this profile.') })
    return () => { active = false }
  }, [id, demoName])
  useEffect(() => {
    if (!open) return
    let active = true
    const request = demoName
      ? Promise.resolve([id === 'demo' ? { id: 'demo-sam', name: 'Sam' } : { id: 'demo', name: 'Alex' }])
      : loadAthleteFriends(id)
    void request.then(value => { if (active) { setFriends(value); setError('') } },
      () => { if (active) setError('Could not load these friends.') })
    return () => { active = false }
  }, [id, open, demoName])
  const canList = profile?.relation === 'friend' || profile?.relation === 'self'
  const count = profile && `${profile.friend_count} ${profile.friend_count === 1 ? 'friend' : 'friends'}`
  return <>
    <PageHeader title="Athlete profile" onBack={() => location.key === 'default' ? navigate('/') : navigate(-1)} />
    <div className="space-y-4 p-4 pb-tabbar">
      {error && <p role="alert">{error}</p>}
      {profile === undefined && !error && <p role="status">Loading profile…</p>}
      {profile === null && <p>This profile is unavailable.</p>}
      {profile && <>
        <div className="flex items-center gap-3">
          <Avatar accountId={id} size={56} />
          <div><p className="font-semibold">{profile.name}</p>
            {canList ? <button className="min-h-11 text-sm text-[#e39479]" aria-expanded={open} onClick={() => setOpen(!open)}>{count}</button> : count}
            {profile.mutual_friend_count > 0 && <span className="ml-2 text-sm text-[#949494]">· {profile.mutual_friend_count} mutual</span>}
          </div>
        </div>
        {open && <section aria-label="Friends">
          {!friends && !error && <p role="status">Loading friends…</p>}
          {friends?.length === 0 && <p>No friends yet.</p>}
          {friends && <ul className="divide-y divide-[#292929]">{friends.map(friend =>
            <li key={friend.id}>
              <Link className="flex min-h-11 items-center gap-3" to={`/athletes/${friend.id}`}>
                <Avatar accountId={friend.id} size={32} />{friend.name}
              </Link>
            </li>
          )}</ul>}
        </section>}
      </>}
    </div>
  </>
}
