import { findAthletes, matchingFriends, requestByUsername, searchPrefix, type AthleteSearchResult, type AthleteSummary } from '../../lib/friends'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { UserRoundPlus } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { useSocialList } from '../../hooks/useSocialList'
import { DEMO_ATHLETES } from '../../lib/demoAthletes'
import { useInviteLink } from '../../hooks/useInviteLink'
import { Button } from '../shared/Button'
import { PageHeader } from '../layout/PageHeader'
import { Avatar } from '../avatar/Avatar'
import { useAppStore } from '../../store/useAppStore'
import { completedWorkoutCount, countLabel } from '../../lib/athleteProfile'

export function AddFriends() {
  return <Link to="/friends/search" className="inline-flex min-h-11 items-center gap-2 px-2 text-sm font-medium">
    <UserRoundPlus size={17} aria-hidden /> Add friends
  </Link>
}

export function FriendSearchPage() {
  const { user } = useAuth()
  const [query, setQuery] = useState('')
  const { notice, invite } = useInviteLink(user?.id)
  const { rows: friends } = useSocialList('friends', user?.id)
  const prefix = searchPrefix(query)
  const friendMatches = matchingFriends(friends, query)
  return <>
    <SocialHeader title="Add friends" />
    <div className="mx-auto max-w-xl space-y-4 px-4 py-4">
      <label className="grid gap-2 text-sm font-semibold">Find by name or username
        <input type="search" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="Name or @username" maxLength={100}
          value={query} onChange={e => setQuery(e.target.value)} className="rounded-xl border border-[#333] bg-[#161616] px-3 py-2.5" />
      </label>
      {!user && import.meta.env.VITE_DEMO_DATA === 'true' && <p className="text-sm text-[#a8a29e]">This preview searches demo athletes only. Try Alex or Sam.</p>}
      {prefix && (Array.from(prefix).length >= 2
        ? <>
          {friendMatches.length > 0 && <FriendMatches friends={friendMatches} />}
          <SearchResults key={user?.id + '/' + prefix} prefix={prefix} signedIn={!!user} heading={friendMatches.length > 0} />
        </>
        : <p role="status" className="text-sm text-[#a8a29e]">Enter at least two characters.</p>)}
      <div className="border-t border-[#292929] pt-4">
        <Button size="sm" onClick={() => void invite()}>Invite a friend</Button>
        <p role="status" className="mt-2 text-sm">{notice}</p>
      </div>
    </div>
  </>
}

function FriendMatches({ friends }: { friends: AthleteSummary[] }) {
  return <section aria-label="Your friends">
    <h2 className="text-sm font-semibold text-[#a8a29e]">Your friends</h2>
    <ul className="divide-y divide-[#292929]">{friends.map(friend =>
      <li key={friend.id}><Link to={`/athletes/${friend.id}`} className="flex items-center gap-3 py-3">
        <Avatar accountId={friend.id} size={36} />
        <strong className="min-w-0 flex-1 truncate">{friend.name}</strong>
        <span className="text-sm text-[#a8a29e]">Friends</span>
      </Link></li>
    )}</ul>
  </section>
}

function SearchResults({ prefix, signedIn, heading }: { prefix: string; signedIn: boolean; heading: boolean }) {
  const [rows, setRows] = useState<AthleteSearchResult[]>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [attempt, setAttempt] = useState(0)
  const demo = !signedIn && import.meta.env.VITE_DEMO_DATA === 'true'
  useEffect(() => {
    if (!signedIn && !demo) return
    let active = true
    const timer = window.setTimeout(() => {
      const search = demo ? Promise.resolve(DEMO_ATHLETES.filter(row => row.username.startsWith(prefix) || row.name.toLowerCase().includes(prefix))) : findAthletes(prefix)
      void search.then(value => { if (active) { setRows(value); setError('') } },
        () => { if (active) setError('Could not search for athletes.') })
    }, 250)
    return () => { active = false; window.clearTimeout(timer) }
  }, [demo, signedIn, prefix, attempt])
  async function add(row: AthleteSearchResult) {
    setBusy(row.id)
    setError('')
    try {
      if (!demo) await requestByUsername(row)
      setRows(current => current?.map(athlete => athlete.id === row.id ? { ...athlete, relation: 'requested' } : athlete))
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not send your request.') }
    finally { setBusy('') }
  }
  if (!signedIn && !demo) return <p>Connect your account to find athletes.</p>
  return <section aria-label="Search results">
    {heading && <h2 className="mt-2 text-sm font-semibold text-[#a8a29e]">Add new friends</h2>}
    {error && <p role="alert">{error} <button className="underline" onClick={() => setAttempt(n => n + 1)}>Retry search</button></p>}
    {!rows && !error && <p role="status">Searching…</p>}
    {rows?.length === 0 && <p role="status">{heading ? 'No one else matches.' : 'No matching athletes.'}</p>}
    {rows?.map(row => <div key={row.id} className="flex items-center gap-3 border-b border-[#292929] py-3">
      <Link to={`/athletes/${row.id}?username=${encodeURIComponent(row.username)}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar accountId={row.id} size={36} />
        <span className="min-w-0"><strong className="block truncate">{row.name}</strong><span className="text-sm text-[#a8a29e]">@{row.username}</span></span>
      </Link>
      {row.relation === 'incoming' ? <Link to="/notifications" className="text-sm text-[#e39479]">View request</Link>
        : <Button size="sm" variant="secondary" disabled={!!busy || row.relation === 'requested'} onClick={() => void add(row)}>
          {row.relation === 'requested' ? 'Pending' : busy === row.id ? 'Sending…' : 'Add friend'}
        </Button>}
    </div>)}
  </section>
}

function SocialHeader({ title, fallback = '/' }: { title: string; fallback?: string }) {
  const navigate = useNavigate()
  const location = useLocation()
  return <PageHeader title={title} onBack={() => location.key === 'default' ? navigate(fallback) : navigate(-1)} />
}

export function MyFriendsPage() {
  const { user } = useAuth()
  const { rows, failed, retry } = useSocialList('friends', user?.id)
  const [query, setQuery] = useState('')
  const matches = rows?.filter(friend => friend.name.toLowerCase().includes(query.trim().toLowerCase()))
  return <>
    <SocialHeader title="Friends" fallback="/you" />
    <div className="mx-auto max-w-xl px-4 py-4">
      {failed && <p role="alert">Could not refresh your friends. <button className="underline" onClick={retry}>Retry</button></p>}
      {!failed && user && !rows && <p role="status">Loading friends…</p>}
      {(!user || rows?.length === 0) && <p>No friends yet.</p>}
      {!!rows?.length && <label className="mb-4 grid gap-2 text-sm font-semibold">Search your friends
        <input type="search" autoComplete="off" value={query} onChange={e => setQuery(e.target.value)}
          className="rounded-xl border border-[#333] bg-[#161616] px-3 py-2.5" />
      </label>}
      {!!rows?.length && !matches?.length && <p role="status">No matching friends.</p>}
      <ul className="divide-y divide-[#292929]">{matches?.map(friend =>
        <li key={friend.id}><Link to={`/athletes/${friend.id}`} className="flex items-center gap-3 py-3"><Avatar accountId={friend.id} size={32} />{friend.name}</Link></li>
      )}</ul>
    </div>
  </>
}

export function FriendCount({ userId }: { userId?: string }) {
  const { rows } = useSocialList('friends', userId)
  if (userId && !rows) return <Link to="/you/friends">Friends</Link>
  const count = rows?.length ?? 0
  return <Link to="/you/friends" className="hover:underline">{count} {count === 1 ? 'friend' : 'friends'}</Link>
}

export function WorkoutCount() {
  const count = useAppStore(s => completedWorkoutCount(s.loggedSessions))
  return <Link to="/you/past-activities" className="hover:underline">{countLabel(count, 'workout')}</Link>
}
