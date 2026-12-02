import { Home, Clock, TrendingUp, type LucideIcon } from 'lucide-react'

export interface NavItem {
  path: string
  icon: LucideIcon
  label: string
}

export const NAV_ITEMS: NavItem[] = [
  { path: '/', icon: Home, label: 'Home' },
  { path: '/history', icon: Clock, label: 'History' },
  { path: '/progress', icon: TrendingUp, label: 'Progress' },
]

const FULLSCREEN_ROUTES = ['/session/', '/plan']

const NO_TAB_BAR_ROUTES = ['/settings']

export function isFullscreenRoute(pathname: string): boolean {
  return FULLSCREEN_ROUTES.some((r) => pathname.startsWith(r))
}

export function hidesSideNav(pathname: string): boolean {
  return isFullscreenRoute(pathname) && !pathname.startsWith('/session/')
}

export function hidesTabBar(pathname: string): boolean {
  return isFullscreenRoute(pathname) || NO_TAB_BAR_ROUTES.some((r) => pathname.startsWith(r))
}
