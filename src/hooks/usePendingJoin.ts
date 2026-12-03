import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { friendsChanged } from '../lib/socialCache'
import { WORKOUT_POSTS_CHANGED } from '../lib/workoutFeed'
import { acceptFriendLink, clearPendingJoin, finishPendingJoin, readPendingJoin } from '../lib/friends'

export function usePendingJoin() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const userId = user?.id
  useEffect(() => {
    if (!userId) return
    let active = true
    void finishPendingJoin({
      read: () => readPendingJoin(),
      accept: acceptFriendLink,
      clear: (code) => clearPendingJoin(code),
    }).then((join) => {
      if (!active || !join) return
      navigate('/', { state: { join } })
      if ('joined' in join) {
        friendsChanged()
        window.dispatchEvent(new Event(WORKOUT_POSTS_CHANGED))
      }
    })
    return () => { active = false }
  }, [userId, navigate])
}
