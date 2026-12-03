import { Dumbbell, House, UserRound, type LucideIcon } from 'lucide-react'

export interface NavItem {
  path: string
  icon: LucideIcon
  label: string
}

export const NAV_ITEMS: NavItem[] = [
  { path: '/', icon: House, label: 'Home' },
  { path: '/workout', icon: Dumbbell, label: 'Workout' },
  { path: '/you', icon: UserRound, label: 'You' },
]

const FULLSCREEN_ROUTES = ['/session/', '/plan']

const NO_TAB_BAR_ROUTES = ['/settings', '/notifications', '/friends/search', '/you/friends']

export function isFullscreenRoute(pathname: string): boolean {
  return FULLSCREEN_ROUTES.some((r) => pathname.startsWith(r))
}

export function hidesSideNav(pathname: string): boolean {
  return isFullscreenRoute(pathname) && !pathname.startsWith('/session/')
}

export function hidesTabBar(pathname: string): boolean {
  return isFullscreenRoute(pathname) || NO_TAB_BAR_ROUTES.some((r) => pathname.startsWith(r))
}
