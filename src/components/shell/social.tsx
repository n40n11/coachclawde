import { useCallback, useEffect, useId, useState } from 'react'
import { Bell, Search, UserRoundPlus } from 'lucide-react'
import { BottomSheet, SheetCloseButton } from '../shared/BottomSheet'
import { Button } from '../shared/Button'
import { ProfileAvatar } from './avatar'
import { hasFixture } from './fixtures'
import { useInviteLink } from '../../hooks/useInviteLink'
import { loadIncomingFriendRequests, respondFriendRequest, type AthleteSummary } from '../../lib/friends'

const iconButton = 'relative hit-target size-9 grid place-items-center rounded-2xl bg-[#1a1a1a] text-[#949494] hover:text-[#f5f5f0] transition-colors'
const inputClass = 'w-full rounded-xl border border-[#333] bg-[#161616] px-3 py-2.5 text-base text-[#f5f5f0]'

const FIXTURE_REQUESTS: AthleteSummary[] = [
  { id: 'fixture-sam', name: 'Sam' } as AthleteSummary,
  { id: 'fixture-priya', name: 'Priya' } as AthleteSummary,
]

export function AddFriendsPill({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative hit-target h-9 px-3 flex items-center gap-1.5 rounded-2xl bg-accent-fill hover:bg-accent-fill-hover text-white transition-colors text-xs font-medium"
    >
      <UserRoundPlus size={16} aria-hidden />
      Add friends
    </button>
  )
}

export function AddFriends({ userId }: { userId: string | undefined }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <AddFriendsPill onClick={() => setOpen(true)} />
      {open && <FriendSearchSheet userId={userId} onClose={() => setOpen(false)} />}
    </>
  )
}

export function FriendSearchSheet({ userId, onClose, initialQuery = '' }: {
  userId: string | undefined
  onClose: () => void
  initialQuery?: string
}) {
  const [query, setQuery] = useState(initialQuery)
  const { notice, invite } = useInviteLink(userId)
  const fieldId = useId()
  return (
    <BottomSheet label="Add friends" onClose={onClose}>
      <div className="flex shrink-0 items-center justify-between px-5 pt-4">
        <h2 className="text-lg font-semibold text-[#f5f5f0]">Add friends</h2>
        <SheetCloseButton onClose={onClose} />
      </div>
      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 pt-2 pb-edge">
        <div className="space-y-1.5">
          <label htmlFor={fieldId} className="text-sm font-semibold text-[#f5f5f0]">Search by username</label>
          <input id={fieldId} type="search" autoComplete="off" autoCapitalize="none" spellCheck={false}
            className={inputClass} value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <p className="text-sm text-[#a8a29e]">
          {query.trim() ? `No athletes found for “${query.trim()}”.` : 'Find a friend by their username.'}
        </p>
        <div className="space-y-2 border-t border-[#2a2a2a] pt-4">
          <p className="text-sm text-[#a8a29e]">Not on Coach Clawde yet? Send them a link to join.</p>
          <Button size="sm" className="min-h-11" onClick={() => void invite()}>
            <UserRoundPlus size={16} aria-hidden /> Invite a friend
          </Button>
          <p role="status" className="empty:hidden wrap-anywhere text-sm text-[#a8a29e]">{notice}</p>
        </div>
      </div>
    </BottomSheet>
  )
}

function useIncomingRequests(userId: string | undefined) {
  const fixture = hasFixture('social')
  const [requests, setRequests] = useState<AthleteSummary[]>(() => (fixture ? FIXTURE_REQUESTS : []))
  const [error, setError] = useState('')

  const load = useCallback(() => {
    if (fixture || !userId) return () => {}
    let active = true
    void loadIncomingFriendRequests(userId).then(
      (list) => { if (active) { setRequests(list); setError('') } },
      () => { if (active) setError('Could not load friend requests. Reopen Notifications to try again.') },
    )
    return () => { active = false }
  }, [fixture, userId])

  useEffect(() => load(), [load])

  async function respond(sender: AthleteSummary, accept: boolean) {
    if (!fixture) await respondFriendRequest(sender.id, accept)
    setRequests((list) => list.filter(({ id }) => id !== sender.id))
  }

  return { requests, error, respond, reload: load }
}

export function NotificationsBell({ userId }: { userId: string | undefined }) {
  const [open, setOpen] = useState(false)
  const inbox = useIncomingRequests(userId)
  const count = inbox.requests.length
  return (
    <>
      <button type="button" className={iconButton} onClick={() => { inbox.reload(); setOpen(true) }}
        aria-label={count ? `Notifications, ${count} pending` : 'Notifications'}>
        <Bell size={17} aria-hidden />
        {count > 0 && (
          <span aria-hidden className="absolute -top-1 -right-1 min-w-4 h-4 px-1 grid place-items-center rounded-full bg-accent-fill text-2xs font-bold leading-none text-white">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </button>
      {open && <NotificationsSheet inbox={inbox} onClose={() => setOpen(false)} />}
    </>
  )
}

function NotificationsSheet({ inbox, onClose }: { inbox: ReturnType<typeof useIncomingRequests>; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')

  async function respond(sender: AthleteSummary, accept: boolean) {
    setBusy(true)
    setError('')
    setFeedback('')
    try {
      await inbox.respond(sender, accept)
      setFeedback(accept ? `You and ${sender.name} are now friends.` : `Declined ${sender.name}.`)
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <BottomSheet label="Notifications" onClose={onClose}>
      <div className="flex shrink-0 items-center justify-between px-5 pt-4">
        <h2 className="text-lg font-semibold text-[#f5f5f0]">Notifications</h2>
        <SheetCloseButton onClose={onClose} />
      </div>
      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto px-5 pt-2 pb-edge">
        {inbox.requests.length === 0 ? (
          <p className="py-2 text-sm text-[#a8a29e]">No pending friend requests.</p>
        ) : (
          <ul aria-label="Friend requests" className="divide-y divide-[#2a2a2a]">
            {inbox.requests.map((sender) => (
              <li key={sender.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <ProfileAvatar name={sender.name} size={36} />
                <span className="min-w-0 flex-1 wrap-anywhere text-sm text-[#f5f5f0]">{sender.name}</span>
                <span className="flex gap-1">
                  <Button size="sm" className="min-h-11" disabled={busy} aria-label={`Accept ${sender.name}`}
                    onClick={() => void respond(sender, true)}>Accept</Button>
                  <Button variant="ghost" size="sm" className="min-h-11" disabled={busy} aria-label={`Decline ${sender.name}`}
                    onClick={() => void respond(sender, false)}>Decline</Button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <p role="status" className="empty:hidden text-sm text-[#a8a29e]">{feedback}</p>
        <p role="alert" className="empty:hidden text-sm text-red-400">{error || inbox.error}</p>
      </div>
    </BottomSheet>
  )
}

export function InviteButton({ userId }: { userId: string | undefined }) {
  const { notice, invite } = useInviteLink(userId)
  return (
    <div className="relative">
      <button type="button" className={iconButton} aria-label="Invite a friend" title="Invite a friend" onClick={() => void invite()}>
        <UserRoundPlus size={17} aria-hidden />
      </button>
      <p role="status" className="empty:hidden absolute right-0 top-full mt-2 w-64 rounded-xl border border-[#2a2a2a] bg-[#161616] px-3 py-2 text-xs text-[#a8a29e] wrap-anywhere shadow-lg z-10">
        {notice}
      </p>
    </div>
  )
}

export function UsernameSearchField({ userId }: { userId: string | undefined }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <form role="search" className="relative w-full max-w-xs" onSubmit={(e) => { e.preventDefault(); setOpen(true) }}>
      <label htmlFor={id} className="sr-only">Search athletes by username</label>
      <Search size={15} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-[#858585]" />
      <input id={id} type="search" placeholder="Search usernames" autoComplete="off" autoCapitalize="none" spellCheck={false}
        value={query} onChange={(e) => setQuery(e.target.value)}
        className="h-9 w-full rounded-2xl border border-[#2a2a2a] bg-[#161616] pl-9 pr-3 text-base text-[#f5f5f0] placeholder:text-[#858585]" />
      {open && <FriendSearchSheet userId={userId} initialQuery={query} onClose={() => setOpen(false)} />}
    </form>
  )
}
