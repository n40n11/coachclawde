import { useEffect, useState, type FormEvent } from 'react'
import { BottomSheet, SheetCloseButton } from '../shared/BottomSheet'
import { Button } from '../shared/Button'
import { connectFriend, getFriendInvite, loadFriends, removeFriend } from '../../lib/workoutFeed'

const inputClass = 'w-full rounded-xl border border-[#333] bg-[#161616] px-3 py-2.5 text-base text-[#f5f5f0]'

export function FriendsSheet({ userId, onClose, onChange }: { userId: string; onClose: () => void; onChange: () => void }) {
  const [invite, setInvite] = useState('')
  const [code, setCode] = useState('')
  const [friends, setFriends] = useState<Awaited<ReturnType<typeof loadFriends>>>([])
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    void Promise.allSettled([getFriendInvite(userId), loadFriends()]).then(([inviteResult, friendsResult]) => {
      if (!active) return
      if (inviteResult.status === 'fulfilled') setInvite(inviteResult.value)
      if (friendsResult.status === 'fulfilled') setFriends(friendsResult.value)
      if (inviteResult.status === 'rejected' || friendsResult.status === 'rejected') {
        setError('Could not load all friend details. Reopen Friends to try again.')
      }
    })
    return () => { active = false }
  }, [userId])

  async function copyInvite() {
    setError('')
    setFeedback('')
    try {
      await navigator.clipboard.writeText(invite)
      setFeedback('Invite code copied.')
    } catch {
      setError('Select the invite code to copy it.')
    }
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !code.trim()) return
    setBusy(true)
    setError('')
    setFeedback('')
    try {
      await connectFriend(code)
      setCode('')
      setFeedback('Friend added.')
      onChange()
      const next = await loadFriends()
      setFriends(next)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not refresh the friends list.')
    } finally {
      setBusy(false)
    }
  }

  async function remove(userA: string, userB: string) {
    setBusy(true)
    setError('')
    setFeedback('')
    try {
      await removeFriend(userA, userB)
      setFriends((list) => list.filter((friend) => friend.user_a !== userA || friend.user_b !== userB))
      onChange()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove this friend.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <BottomSheet label="Friends" onClose={onClose}>
      <div className="flex shrink-0 items-center justify-between px-5 pt-4">
        <h2 className="text-lg font-semibold text-[#f5f5f0]">Friends</h2>
        <SheetCloseButton onClose={onClose} />
      </div>
      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 pt-2 pb-edge">
        <p className="text-sm text-[#a8a29e]">Send your single-use code or enter a friend's code to see each other's workouts and tag each other.</p>
        {invite && (
          <div className="space-y-1.5">
            <label htmlFor="feed-your-code" className="text-sm font-semibold text-[#f5f5f0]">Your invite code</label>
            <div className="flex gap-2">
              <input id="feed-your-code" className={inputClass + ' min-w-0 font-mono'} value={invite} readOnly onFocus={(e) => e.target.select()} />
              <Button variant="secondary" size="sm" onClick={() => void copyInvite()}>Copy</Button>
            </div>
          </div>
        )}
        <form onSubmit={add} className="space-y-1.5">
          <label htmlFor="feed-friend-code" className="text-sm font-semibold text-[#f5f5f0]">Friend's invite code</label>
          <div className="flex gap-2">
            <input id="feed-friend-code" className={inputClass + ' min-w-0'} value={code} maxLength={64}
              autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => setCode(e.target.value)} />
            <Button type="submit" size="sm" loading={busy} disabled={!code.trim()}>Connect</Button>
          </div>
        </form>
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
