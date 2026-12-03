import { useId, useState } from 'react'
import { Search, UserRoundPlus } from 'lucide-react'
import { BottomSheet, SheetCloseButton } from '../shared/BottomSheet'
import { Button } from '../shared/Button'
import { NotificationsButton } from '../feed/NotificationsButton'
import { useWideLayout } from '../../hooks/useWideLayout'
import { useInviteLink } from '../../hooks/useInviteLink'

const iconButton = 'relative hit-target size-9 grid place-items-center rounded-2xl bg-[#1a1a1a] text-[#949494] hover:text-[#f5f5f0] transition-colors'
const inputClass = 'w-full rounded-xl border border-[#333] bg-[#161616] px-3 py-2.5 text-base text-[#f5f5f0]'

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

export function NotificationsBell({ placement }: { placement: 'header' | 'top-bar' }) {
  const wide = useWideLayout()
  return wide === (placement === 'top-bar') ? <NotificationsButton /> : null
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
