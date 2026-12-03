import { useEffect, useState } from 'react'
import { deviceShareTarget, getFriendLink, inviteShare, inviteUrl, shareInvite } from '../lib/friends'

export function useInviteLink(userId: string | undefined) {
  const [link, setLink] = useState<string>()
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!userId) return
    let active = true
    void getFriendLink(userId).then((code) => { if (active) setLink(inviteUrl(window.location.origin, code)) }, () => {})
    return () => { active = false }
  }, [userId])

  async function invite() {
    setNotice('')
    if (!link) return setNotice(userId ? 'Your invite link is still loading. Try again in a moment.' : 'Connect your account to invite friends.')
    const outcome = await shareInvite(inviteShare(link), deviceShareTarget())
    if (outcome === 'copied') setNotice('Invite copied. Paste it to a friend.')
    if (outcome === 'failed') setNotice(`Copy this link to a friend: ${link}`)
  }

  return { link, notice, invite }
}
