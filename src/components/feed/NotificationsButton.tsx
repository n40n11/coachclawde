import { useState } from 'react'
import { Bell } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { useSocialList } from '../../hooks/useSocialList'
import { friendsChanged } from '../../lib/socialCache'
import { respondFriendRequest } from '../../lib/friends'
import { Link } from 'react-router-dom'
import { PageHeader } from '../layout/PageHeader'
import { Button } from '../shared/Button'

export function NotificationsButton() {
  const { user } = useAuth()
  return <RequestInbox key={user?.id ?? 'local'} userId={user?.id} />
}

export function NotificationsPage() {
  const { user } = useAuth()
  return <RequestInbox key={user?.id ?? 'local'} userId={user?.id} page />
}

function RequestInbox({ userId, page = false }: { userId?: string; page?: boolean }) {
  const { rows, failed, retry } = useSocialList('notifications', userId)
  const requests = rows ?? []
  const loaded = !!rows || !userId
  const [actionError, setActionError] = useState('')
  const error = actionError || (failed ? 'Could not refresh your requests.' : '')
  const [busy, setBusy] = useState(false)

  async function respond(id: string, accept: boolean) {
    if (!userId) return
    setBusy(true)
    try {
      await respondFriendRequest(id, accept)
      setActionError('')
      friendsChanged({ userId, sender: id })
    } catch {
      setActionError('Could not update that request. Refresh to see its current status.')
    } finally {
      setBusy(false)
    }
  }

  if (!page) return (
    <Link to="/notifications" aria-label={requests.length ? `Notifications, ${requests.length} pending` : 'Notifications'}
      className="relative grid size-11 place-items-center text-[#f5f5f0]">
      <Bell size={19} aria-hidden />
      {requests.length > 0 && <span aria-hidden className="absolute right-0 top-0 rounded-full bg-accent-fill px-1.5 text-xs text-white">{requests.length}</span>}
    </Link>
  )
  return <>
      <PageHeader title="Notifications" backTo="/" />
      <div className="overflow-y-auto px-5 pt-2 pb-edge">
        {error && <div role="alert">{error} <Button size="sm" variant="ghost" onClick={() => { setActionError(''); retry() }}>Refresh</Button></div>}
        {!error && !loaded && <p role="status">Loading friend requests…</p>}
        {!error && loaded && !requests.length && <p className="py-3 text-sm">No pending friend requests.</p>}
        <ul aria-label="Friend requests" className="divide-y divide-[#2a2a2a]">
          {requests.map(request => <li key={request.id} className="flex flex-wrap items-center gap-2 py-2">
            <Link className="mr-auto wrap-anywhere hover:underline" to={`/athletes/${request.id}`}>{request.name}</Link>
            <Button size="sm" disabled={busy} aria-label={`Accept ${request.name}`} onClick={() => void respond(request.id, true)}>Accept</Button>
            <Button size="sm" variant="ghost" disabled={busy} aria-label={`Decline ${request.name}`} onClick={() => void respond(request.id, false)}>Decline</Button>
          </li>)}
        </ul>
      </div>
  </>
}
