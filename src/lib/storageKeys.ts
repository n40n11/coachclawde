export const STORAGE_KEYS = {
  store: 'coach-clawde-store',
  settings: 'coach-clawde-settings',
  runTourSeen: 'coach-clawde-run-tour-seen',
  analytics: 'coach-clawde-analytics',
  feed: 'coach-clawde-feed',
  friends: 'coach-clawde-friends',
  notifications: 'coach-clawde-notifications',
  pendingJoin: 'coach-clawde-pending-join',
  headbands: 'coach-clawde-headbands',
} as const

const RENAMED: [from: string, to: string][] = [
  ['coach-claude-store', STORAGE_KEYS.store],
  ['coach-claude-settings', STORAGE_KEYS.settings],
  ['coach-claude-run-tour-seen', STORAGE_KEYS.runTourSeen],
]

for (const [from, to] of RENAMED) {
  try {
    const value = localStorage.getItem(from)
    if (value !== null) {
      if (localStorage.getItem(to) === null) localStorage.setItem(to, value)
      localStorage.removeItem(from)
    }
  } catch {
  }
}
