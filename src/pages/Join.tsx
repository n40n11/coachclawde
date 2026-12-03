import { useEffect, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { ClawdeMark } from '../components/shared/ClawdeMark'
import { friendLinkOwner, joinHeading, readJoinCode, savePendingJoin } from '../lib/friends'
import { Login } from './Login'

const JOIN_INTRO = "Create an account to see each other's workouts and tag each other. Already on Coach Clawde? Sign in below."

export function Join() {
  const { code: param = '' } = useParams()
  const code = readJoinCode(`/join/${param}`)
  const { user, loading, configured } = useAuth()
  const [owner, setOwner] = useState<{ code: string; name: string | null }>()
  useState(() => {
    if (code) savePendingJoin(code)
  })

  useEffect(() => {
    if (!code || !configured || user) return
    let active = true
    void friendLinkOwner(code).then(
      (name) => { if (active) setOwner({ code, name }) },
      () => { if (active) setOwner({ code, name: null }) },
    )
    return () => { active = false }
  }, [code, configured, user])

  if (!code || !configured || user) return <Navigate to="/" replace />

  if (loading || owner?.code !== code) {
    return (
      <div className="flex items-center justify-center min-h-svh bg-[#0a0a0a]">
        <ClawdeMark size={56} idle />
        <p role="status" className="sr-only">Loading your invite…</p>
      </div>
    )
  }

  return <Login key="join" startMode="sign-up" heading={joinHeading(owner.name)} intro={JOIN_INTRO} />
}
