import { useEffect, useState } from 'react'
import { BottomSheet, SheetCloseButton } from '../shared/BottomSheet'
import { Button } from '../shared/Button'
import { loadFriends, removeFriend } from '../../lib/workoutFeed'
import {
  deviceShareTarget, inviteShare, loadIncomingFriendRequests, resetFriendLink, respondFriendRequest, shareInvite, type AthleteSummary,
} from '../../lib/friends'

const inputClass = 'w-full rounded-xl border border-[#333] bg-[#161616] px-3 py-2.5 text-base text-[#f5f5f0]'

export function FriendsSheet({ userId, link, onReset, onClose, onChange }: {
  userId: string
  link: string | undefined
  onReset: (code: string) => void
  onClose: () => void
  onChange: () => void
}) {
  const [friends, setFriends] = useState<Awaited<ReturnType<typeof loadFriends>>>([])
  const [requests, setRequests] = useState<AthleteSummary[]>([])
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    void Promise.allSettled([loadFriends(), loadIncomingFriendRequests(userId)]).then(([friendsResult, requestsResult]) => {
      if (!active) return
      if (friendsResult.status === 'fulfilled') setFriends(friendsResult.value)
      if (requestsResult.status === 'fulfilled') setRequests(requestsResult.value)
      if (friendsResult.status === 'rejected' || requestsResult.status === 'rejected') {
        setError('Could not load all friend details. Reopen Friends to try again.')
      }
    })
    return () => { active = false }
  }, [userId])

  async function act(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    setFeedback('')
    try {
      await action()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function share() {
    if (!link) return
    setError('')
    setFeedback('')
    const outcome = await shareInvite(inviteShare(link), deviceShareTarget())
    if (outcome === 'copied') setFeedback('Invite copied. Paste it to a friend.')
    if (outcome === 'failed') setError('Select the link to copy it.')
  }

  async function copy() {
    if (!link) return
    setError('')
    setFeedback('')
    try {
      await navigator.clipboard.writeText(link)
      setFeedback('Link copied.')
    } catch {
      setError('Select the link to copy it.')
    }
  }

  const reset = () => act(async () => {
    onReset(await resetFriendLink())
    setFeedback('New link made. The old one no longer works.')
  })

  const respond = (friend: AthleteSummary, accept: boolean) => act(async () => {
    await respondFriendRequest(friend.id, accept)
    setRequests((list) => list.filter(({ id }) => id !== friend.id))
    if (!accept) return
    setFeedback(`You and ${friend.name} are now friends.`)
    onChange()
    setFriends(await loadFriends())
  })

  const remove = (userA: string, userB: string) => act(async () => {
    await removeFriend(userA, userB)
    setFriends((list) => list.filter((friend) => friend.user_a !== userA || friend.user_b !== userB))
    onChange()
  })

  return (
    <BottomSheet label="Friends" onClose={onClose}>
      <div className="flex shrink-0 items-center justify-between px-5 pt-4">
        <h2 className="text-lg font-semibold text-[#f5f5f0]">Friends</h2>
        <SheetCloseButton onClose={onClose} />
      </div>
      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 pt-2 pb-edge">
        <p className="text-sm text-[#a8a29e]">Anyone who opens your link becomes your friend. You'll see each other's workouts and can tag each other.</p>
        <div className="space-y-1.5">
          <label htmlFor="feed-invite-link" className="text-sm font-semibold text-[#f5f5f0]">Your invite link</label>
          <input id="feed-invite-link" className={inputClass + ' min-w-0 text-sm'} value={link ?? 'Loading…'} readOnly
            onFocus={(e) => e.target.select()} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" className="min-h-11" disabled={!link} onClick={() => void share()}>Share link</Button>
            <Button variant="secondary" size="sm" className="min-h-11" disabled={!link} onClick={() => void copy()}>Copy</Button>
            <Button variant="ghost" size="sm" className="min-h-11 ml-auto" disabled={!link || busy} onClick={() => void reset()}>
              Reset link
            </Button>
          </div>
        </div>
        {requests.length > 0 && (
          <section aria-labelledby="friend-requests-title" className="space-y-1">
            <h3 id="friend-requests-title" className="text-sm font-semibold text-[#f5f5f0]">Friend requests</h3>
            <ul className="divide-y divide-[#2a2a2a]">
              {requests.map((friend) => (
                <li key={friend.id} className="flex flex-wrap items-center justify-between gap-x-3 py-1">
                  <span className="min-w-0 wrap-anywhere text-sm text-[#f5f5f0]">{friend.name}</span>
                  <span className="flex gap-1">
                    <Button size="sm" className="min-h-11" disabled={busy} aria-label={`Accept ${friend.name}`}
                      onClick={() => void respond(friend, true)}>Accept</Button>
                    <Button variant="ghost" size="sm" className="min-h-11" disabled={busy} aria-label={`Decline ${friend.name}`}
                      onClick={() => void respond(friend, false)}>Decline</Button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {friends.length > 0 && (
          <ul aria-label="Connected friends" className="divide-y divide-[#2a2a2a]">
            {friends.map(({ user_a, user_b, name_a, name_b }) => {
              const name = user_a === userId ? name_b : name_a
              return (
                <li key={user_a + '/' + user_b} className="flex items-center justify-between gap-3 py-1">
                  <span className="min-w-0 wrap-anywhere text-sm text-[#f5f5f0]">{name}</span>
                  <Button variant="ghost" size="sm" className="min-h-11" aria-label={`Remove ${name} from friends`}
                    disabled={busy} onClick={() => void remove(user_a, user_b)}>Remove</Button>
                </li>
              )
            })}
          </ul>
        )}
        <p role="status" className="empty:hidden text-sm text-[#a8a29e]">{feedback}</p>
        <p role="alert" className="empty:hidden text-sm text-red-400">{error}</p>
      </div>
    </BottomSheet>
  )
}
