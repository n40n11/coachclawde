import { shellFixtures, type ShellFixture } from '../../lib/appShell'

const active = typeof window === 'undefined'
  ? new Set<ShellFixture>()
  : shellFixtures(window.location.search, import.meta.env.VITE_DEMO_DATA === 'true')

export function hasFixture(name: ShellFixture): boolean {
  return active.has(name)
}
