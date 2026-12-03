import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { loadIncomingFriendRequests, respondFriendRequest, type AthleteSummary } from '../../lib/friends'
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
  const [requests, setRequests] = useState<AthleteSummary[]>([])
  const [loaded, setLoaded] = useState(!userId)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const version = useRef(0)

  const invalidate = useCallback(() => { version.current++ }, [])

  const refresh = useCallback(async () => {
    if (!userId) return
    const sequence = ++version.current
    try {
      const next = await loadIncomingFriendRequests(userId)
      if (sequence !== version.current) return
      setRequests(next)
      setLoaded(true)
      setError('')
    } catch {
      if (sequence === version.current) setError('Could not load your requests.')
    }
  }, [userId])

  useEffect(() => {
    if (!userId) return
    const refreshVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    refreshVisible()
    const timer = window.setInterval(refreshVisible, 60_000)
    document.addEventListener('visibilitychange', refreshVisible)
    return () => {
      invalidate()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshVisible)
    }
  }, [invalidate, refresh, userId])

  async function respond(id: string, accept: boolean) {
    setBusy(true)
    try {
      await respondFriendRequest(id, accept)
      version.current++
      setRequests(current => current.filter(request => request.id !== id))
      window.dispatchEvent(new Event('friends-changed'))
      await refresh()
    } catch {
      setError('Could not update that request. Refresh to see its current status.')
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
        {error && <div role="alert">{error} <Button size="sm" variant="ghost" onClick={() => void refresh()}>Refresh</Button></div>}
        {!error && !loaded && <p role="status">Loading friend requests…</p>}
        {!error && loaded && !requests.length && <p className="py-3 text-sm">No pending friend requests.</p>}
        <ul aria-label="Friend requests" className="divide-y divide-[#2a2a2a]">
          {requests.map(request => <li key={request.id} className="flex flex-wrap items-center gap-2 py-2">
            <span className="mr-auto wrap-anywhere">{request.name}</span>
            <Button size="sm" disabled={busy} aria-label={`Accept ${request.name}`} onClick={() => void respond(request.id, true)}>Accept</Button>
            <Button size="sm" variant="ghost" disabled={busy} aria-label={`Decline ${request.name}`} onClick={() => void respond(request.id, false)}>Decline</Button>
          </li>)}
        </ul>
      </div>
  </>
}
