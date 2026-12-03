import { useId, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { UserRoundPlus } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { useSocialList } from '../../hooks/useSocialList'
import { useInviteLink } from '../../hooks/useInviteLink'
import { Button } from '../shared/Button'
import { PageHeader } from '../layout/PageHeader'
import { Avatar } from '../avatar/Avatar'

export function AddFriends() {
  return <Link to="/friends/search" className="inline-flex min-h-11 items-center gap-2 px-2 text-sm font-medium">
    <UserRoundPlus size={17} aria-hidden /> Add friends
  </Link>
}

export function FriendSearchPage() {
  const { user } = useAuth()
  return <FriendSearch key={user?.id ?? 'local'} userId={user?.id} />
}

function FriendSearch({ userId }: { userId?: string }) {
  const [query, setQuery] = useState('')
  const { rows, failed, retry } = useSocialList('friends', userId)
  const friends = rows ?? []
  const status = failed ? 'Could not refresh your friends.' : userId && !rows ? 'Loading friends…' : ''
  const { notice, invite } = useInviteLink(userId)
  const fieldId = useId()
  const navigate = useNavigate()
  const location = useLocation()
  const matches = friends.filter(friend => friend.name.toLowerCase().includes(query.trim().toLowerCase()))
  return <>
    <PageHeader title="Find friends" onBack={() => location.key === 'default' ? navigate('/') : navigate(-1)} />
    <div className="px-4 py-4">
      <label htmlFor={fieldId} className="text-sm font-semibold">Search your friends</label>
      <input id={fieldId} type="search" autoComplete="off" value={query} onChange={e => setQuery(e.target.value)}
        className="mt-2 w-full rounded-xl border border-[#333] bg-[#161616] px-3 py-2.5" />
      <p role="status" className="py-3 text-sm text-[#a8a29e]">{status || (!matches.length && (query ? 'No matching friends.' : 'Your friends will appear here.'))}</p>
      {failed && <Button onClick={retry} size="sm">Retry</Button>}
      <ul className="divide-y divide-[#292929]">{matches.map(friend =>
        <li key={friend.id}><Link to={`/athletes/${friend.id}`} className="flex items-center gap-3 py-3"><Avatar accountId={friend.id} size={32} />{friend.name}</Link></li>
      )}</ul>
      <div className="border-t border-[#292929] pt-4">
        <Button size="sm" onClick={() => void invite()}>Invite a friend</Button>
        <p role="status" className="mt-2 text-sm">{notice}</p>
      </div>
    </div>
  </>
}

export function FriendCount({ userId }: { userId?: string }) {
  const { rows } = useSocialList('friends', userId)
  if (userId && !rows) return <Link to="/friends/search">Friends</Link>
  const count = rows?.length ?? 0
  return <Link to="/friends/search" className="hover:underline">{count} {count === 1 ? 'friend' : 'friends'}</Link>
}
