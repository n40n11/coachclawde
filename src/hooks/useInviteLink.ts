import { useEffect, useState } from 'react'
import { deviceShareTarget, getFriendLink, inviteShare, inviteUrl, shareInvite } from '../lib/friends'

export function useInviteLink(userId: string | undefined) {
  const [saved, setLink] = useState<{ userId: string; url: string }>()
  const link = saved && saved.userId === userId ? saved.url : undefined
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!userId) return
    let active = true
    void getFriendLink(userId).then((code) => { if (active) setLink({ userId, url: inviteUrl(window.location.origin, code) }) }, () => {})
    return () => { active = false }
  }, [userId])

  async function invite() {
    setNotice('')
    if (!userId) return setNotice('Connect your account to invite friends.')
    let url = link
    if (!url) {
      try {
        url = inviteUrl(window.location.origin, await getFriendLink(userId))
        setLink({ userId, url })
      } catch {
        return setNotice('Could not load your invite link. Try again.')
      }
    }
    const outcome = await shareInvite(inviteShare(url), deviceShareTarget())
    if (outcome === 'copied') setNotice('Invite copied. Paste it to a friend.')
    if (outcome === 'failed') setNotice(`Copy this link to a friend: ${url}`)
  }

  return { link, notice, invite }
}
