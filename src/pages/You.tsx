import { useAuth } from '../auth/AuthProvider'
import { FriendCount, WorkoutCount } from '../components/shell/social'
import { Activity, Clock, Settings, TrendingUp } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { HeaderIconLink, PageHeader } from '../components/layout/PageHeader'
import { useAppStore } from '../store/useAppStore'

const sections = [
  { to: '/you/progress', label: 'Progress', icon: TrendingUp },
  { to: '/you/recovery', label: 'Recovery', icon: Activity },
  { to: '/you/past-activities', label: 'Past Activities', icon: Clock },
]

export function You() {
  const { user } = useAuth()
  const name = useAppStore((s) => s.profile.name)
  return (
    <div className="flex flex-col min-h-svh">
      <div className="@3xl/app:hidden"><PageHeader
        title="You"
        subtitle={name}
        right={
          <div className="flex items-center gap-2">
            <HeaderIconLink to="/settings" label="Settings"><Settings size={16} aria-hidden /></HeaderIconLink>
          </div>
        }
        below={
          <>
            <div className="flex gap-2 px-4 text-sm text-[#e39479]"><WorkoutCount /><span aria-hidden className="text-[#949494]">·</span><FriendCount key={user?.id} userId={user?.id} /></div>
            <nav aria-label="You" className="grid grid-cols-3 px-4">
              {sections.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) => `flex min-h-12 flex-col items-center justify-center gap-1 border-b-2 py-2 text-center text-xs font-semibold ${
                    isActive ? 'border-[#d97756] text-[#f5f5f0]' : 'border-transparent text-[#949494] hover:text-[#f5f5f0]'
                  }`}
                >
                  <Icon size="1.2em" aria-hidden />
                  {label}
                </NavLink>
              ))}
            </nav>
          </>
        }
      /></div>
      <Outlet />
    </div>
  )
}
