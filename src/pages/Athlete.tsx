import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Avatar } from '../components/avatar/Avatar'
import { PageHeader } from '../components/layout/PageHeader'
import { findAthletes, loadAthleteProfile, loadAthleteFriends, type AthleteProfile, type AthleteSummary } from '../lib/friends'
import { demoAthleteProfile, friendCountShown } from '../lib/demoAthletes'
import { useSocialList } from '../hooks/useSocialList'

export function AthletePage() {
  const { id } = useParams()
  const { user } = useAuth()
  const username = new URLSearchParams(useLocation().search).get('username')
  return <Athlete key={[user?.id, id, username].join('/')} id={id ?? ''} username={username} userId={user?.id} />
}

function Athlete({ id, username, userId }: { id: string; username: string | null; userId?: string }) {
  const [profile, setProfile] = useState<AthleteProfile | null>()
  const [discovered, setDiscovered] = useState<AthleteSummary>()
  const [friends, setFriends] = useState<AthleteSummary[]>()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  const { rows: ownFriends } = useSocialList('friends', userId)
  const demoProfile = import.meta.env.VITE_DEMO_DATA === 'true' ? demoAthleteProfile(id) : undefined
  const demoName = demoProfile?.name
  useEffect(() => {
    let active = true
    const request = demoName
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
  }, [id, demoName, username])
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
  const friendCount = profile && friendCountShown(profile, ownFriends)
  const count = profile && `${friendCount} ${friendCount === 1 ? 'friend' : 'friends'}`
  return <>
    <PageHeader title="Athlete profile" onBack={() => location.key === 'default' ? navigate('/') : navigate(-1)} />
    <div className="space-y-4 p-4 pb-tabbar">
      {error && <p role="alert">{error}</p>}
      {profile === undefined && !error && <p role="status">Loading profile…</p>}
      {profile === null && !discovered && <p>This profile is unavailable.</p>}
      {discovered && <div className="flex items-center gap-3">
        <Avatar accountId={id} size={56} />
        <div><h2 className="font-semibold">{discovered.name}</h2><p className="text-sm text-[#a8a29e]">@{username}</p></div>
      </div>}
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
