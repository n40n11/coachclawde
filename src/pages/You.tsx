import { Activity, Clock, Settings, TrendingUp } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { HeaderIconLink, PageHeader } from '../components/layout/PageHeader'
import { NotificationsButton } from '../components/feed/NotificationsButton'
import { useAppStore } from '../store/useAppStore'

const sections = [
  { to: '/you/progress', label: 'Progress', icon: TrendingUp },
  { to: '/you/recovery', label: 'Recovery', icon: Activity },
  { to: '/you/past-activities', label: 'Past Activities', icon: Clock },
]

export function You() {
  const name = useAppStore((s) => s.profile.name)
  return (
    <div className="flex flex-col min-h-svh">
      <PageHeader
        title="You"
        subtitle={name}
        right={
          <div className="flex items-center gap-2">
            <NotificationsButton />
            <HeaderIconLink to="/settings" label="Settings"><Settings size={16} aria-hidden /></HeaderIconLink>
          </div>
        }
        below={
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
        }
      />
      <Outlet />
    </div>
  )
}
