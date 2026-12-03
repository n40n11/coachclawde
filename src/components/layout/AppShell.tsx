import type { ReactNode, RefObject } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Activity, Clock, Dumbbell, Newspaper, Settings, TrendingUp, type LucideIcon } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { useAppStore } from '../../store/useAppStore'
import { DESTINATIONS, type Destination } from '../../lib/appShell'
import { BottomNav } from './BottomNav'
import { BetaBannerSlot } from './BetaBanner'
import { hidesSideNav } from './navItems'
import { ProfileAvatar } from '../shell/avatar'
import { InviteButton, NotificationsBell, UsernameSearchField } from '../shell/social'
import { WorkoutDockSlot } from '../shell/dock'
import { useDockReservation, useWorkoutDock } from '../shell/dockState'
import { NextWorkoutLink, NextWorkoutPanel } from '../workout/NextWorkoutPanel'

const ICONS: Record<Destination, LucideIcon> = {
  feed: Newspaper,
  progress: TrendingUp,
  recovery: Activity,
  'past-activities': Clock,
}

const railLink = (isActive: boolean) => `w-full flex items-center gap-3 h-11 px-3 rounded-2xl text-sm font-medium transition-colors duration-150 ${
  isActive ? 'bg-[#d97756]/15 text-[#d97756]' : 'text-[#949494] hover:bg-[#161616] hover:text-[#a8a29e]'
}`

export function AppShell({ children, pageRef, loading = false }: {
  children: ReactNode
  pageRef?: RefObject<HTMLDivElement | null>
  loading?: boolean
}) {
  const { pathname } = useLocation()
  const chrome = !hidesSideNav(pathname)
  const dock = useWorkoutDock()
  useDockReservation(dock)
  return (
    <div className="app-shell flex min-h-svh flex-col">
      <div className="flex flex-1">
        {chrome && <SideRail loading={loading} />}
        <div className="flex min-w-0 flex-1 flex-col">
          <BetaBannerSlot />
          {chrome && <TopBar />}
          <div className="flex flex-1">
            <main className="app-main flex-1 min-w-0 @3xl/app:pr-(--safe-right) @5xl/app:pr-0">
              <div ref={pageRef} className="w-full max-w-md @3xl/app:max-w-xl @5xl/app:max-w-2xl mx-auto min-h-svh relative">
                {children}
              </div>
            </main>
            {chrome && !loading && (
              <aside aria-label="Next workout"
                className="hidden @5xl/app:block w-80 shrink-0 self-start sticky top-(--shell-top) max-h-[calc(100svh-var(--shell-top))] overflow-y-auto px-4 pt-4 pb-edge pr-[max(1rem,var(--safe-right))]">
                <NextWorkoutPanel />
              </aside>
            )}
          </div>
        </div>
      </div>
      <BottomNav />
      <WorkoutDockSlot />
    </div>
  )
}

function SideRail({ loading }: { loading: boolean }) {
  const name = useAppStore((s) => s.profile.name)
  return (
    <nav aria-label="Primary"
      className="hidden @3xl/app:flex sidebar-dock shrink-0 sticky top-0 h-svh flex-col gap-1 pr-3 pt-safe pb-[max(1.5rem,calc(var(--safe-bottom)+0.75rem),calc(var(--dock-h)+0.75rem))] border-r border-[#1a1a1a] overflow-y-auto">
      <Link to="/you" className="flex items-center gap-3 rounded-2xl px-2 pt-3 pb-4 hover:bg-[#161616]">
        <ProfileAvatar name={name} size={44} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-[#f5f5f0]">{name || 'You'}</span>
          <span className="block text-xs text-[#949494]">View profile</span>
        </span>
      </Link>
      <ul className="flex flex-col gap-1">
        {DESTINATIONS.map(({ id, path, label }) => {
          const Icon = ICONS[id]
          return (
            <li key={id}>
              <NavLink to={path} end={path === '/'} className={({ isActive }) => railLink(isActive)}>
                {({ isActive }) => (
                  <>
                    <Icon size="1.125em" strokeWidth={isActive ? 2.5 : 1.8} aria-hidden />
                    {label}
                  </>
                )}
              </NavLink>
            </li>
          )
        })}
        <li className="mt-2 border-t border-[#1a1a1a] pt-2">
          <NavLink to="/workout" className={({ isActive }) => railLink(isActive)}>
            {({ isActive }) => (
              <>
                <Dumbbell size="1.125em" strokeWidth={isActive ? 2.5 : 1.8} aria-hidden />
                Workout
              </>
            )}
          </NavLink>
        </li>
      </ul>
      {!loading && <div className="mt-auto pt-4 @5xl/app:hidden"><NextWorkoutLink /></div>}
    </nav>
  )
}

function TopBar() {
  const { user } = useAuth()
  return (
    <div className="hidden @3xl/app:flex sticky top-0 z-40 h-(--shell-top) items-end bg-[#0a0a0a]/95 backdrop-blur-xl border-b border-[#1a1a1a]">
      <div className="flex h-14 w-full items-center gap-3 px-4 pr-[max(1rem,var(--safe-right))]">
        <UsernameSearchField userId={user?.id} />
        <div className="ml-auto flex items-center gap-2">
          <InviteButton userId={user?.id} />
          <NotificationsBell userId={user?.id} />
          <Link to="/settings" aria-label="Settings" title="Settings"
            className="relative hit-target size-9 grid place-items-center rounded-2xl bg-[#1a1a1a] text-[#949494] hover:text-[#f5f5f0] transition-colors">
            <Settings size={17} aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  )
}
