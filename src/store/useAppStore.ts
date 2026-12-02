import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { SetClock, AppState, UserProfile, WeekPlan, LoggedSession, TimerState } from '../types'
import { DEFAULT_PROFILE } from '../lib/profileData'
import { STORAGE_KEYS } from '../lib/storageKeys'
import { getMonday, toLocalISODate } from '../lib/weekUtils'
import { normalizePlan } from '../lib/workout'
import { IDLE_TIMER, settleRest } from '../lib/restTimer'
import { scopePlansAndLogs, scopeSessionIds } from '../lib/planIds'
import { PROFILE_ID, recordChange, type OutboxEntry } from '../lib/outbox'

const readPlan = (p: WeekPlan) => scopeSessionIds(normalizePlan(p))

function readAll(plans: WeekPlan[], logs: LoggedSession[]) {
  return scopePlansAndLogs(plans.map(normalizePlan), logs)
}

interface AppStore extends AppState {
  setProfile: (profile: Partial<UserProfile>) => void
  addWeekPlan: (plan: WeekPlan) => void
  updateWeekPlan: (id: string, updates: Partial<WeekPlan>) => void
  addLoggedSession: (session: LoggedSession) => void
  updateLoggedSession: (id: string, updates: Partial<LoggedSession>) => void
  removeLoggedSession: (id: string) => void
  setActiveSession: (id: string | null) => void
  setTimer: (timer: TimerState) => void
  clearTimer: () => void
  setClock: SetClock | null
  startSetClock: (sessionId: string | null, at?: number) => void
  getCurrentWeekPlan: () => WeekPlan | undefined
  getLastNSessions: (n: number) => LoggedSession[]
  restoreFromRemote: (data: { profile: UserProfile; weekPlans: WeekPlan[]; loggedSessions: LoggedSession[] }) => void
  outbox: OutboxEntry[]
  outboxSeeded: boolean
  setOutbox: (outbox: OutboxEntry[], seeded: boolean) => void
  clearPushed: (pushed: OutboxEntry[]) => void
  reset: () => void
}

function restoreTimer(timer: TimerState | undefined, clock: SetClock | null): { timer: TimerState; setClock: SetClock | null } {
  const { timer: t, setClock } = settleRest(timer ?? IDLE_TIMER, clock, Date.now())
  return { timer: t, setClock }
}

const DEFAULT_TIMER = IDLE_TIMER

export const useAppStore = create<AppStore>()(
  persist(
    (set, get) => ({
      profile: DEFAULT_PROFILE,
      weekPlans: [],
      loggedSessions: [],
      activeSessionId: null,
      timer: DEFAULT_TIMER,
      setClock: null,
      outbox: [],
      outboxSeeded: false,

      setOutbox: (outbox, seeded) => set({ outbox, outboxSeeded: seeded }),

      clearPushed: (pushed) =>
        set((s) => ({
          outbox: s.outbox.filter((e) => !pushed.some((p) => p.collection === e.collection && p.id === e.id && p.seq === e.seq)),
        })),

      startSetClock: (sessionId, at) =>
        set({ setClock: sessionId ? { sessionId, startedAt: at ?? Date.now() } : null }),

      setProfile: (updates) =>
        set((s) => ({
          profile: { ...s.profile, ...updates, updatedAt: new Date().toISOString() },
          outbox: recordChange(s.outbox, 'profile', PROFILE_ID, 'upsert'),
        })),

      addWeekPlan: (plan) =>
        set((s) => ({
          weekPlans: [...s.weekPlans, readPlan(plan)],
          outbox: recordChange(s.outbox, 'plans', plan.id, 'upsert'),
        })),

      updateWeekPlan: (id, updates) =>
        set((s) => ({
          weekPlans: s.weekPlans.map((p) => (p.id === id ? readPlan({ ...p, ...updates }) : p)),
          outbox: recordChange(s.outbox, 'plans', id, 'upsert'),
        })),

      addLoggedSession: (session) =>
        set((s) => ({
          loggedSessions: [...s.loggedSessions, session],
          outbox: recordChange(s.outbox, 'sessions', session.id, 'upsert'),
        })),

      updateLoggedSession: (id, updates) =>
        set((s) => ({
          loggedSessions: s.loggedSessions.map((s) =>
            s.id === id ? { ...s, ...updates } : s
          ),
          outbox: recordChange(s.outbox, 'sessions', id, 'upsert'),
        })),

      removeLoggedSession: (id) =>
        set((s) => ({
          loggedSessions: s.loggedSessions.filter((l) => l.id !== id),
          activeSessionId: s.activeSessionId === id ? null : s.activeSessionId,
          outbox: recordChange(s.outbox, 'sessions', id, 'delete'),
        })),

      setActiveSession: (id) => set({ activeSessionId: id }),

      setTimer: (timer) => set({ timer }),

      clearTimer: () => set({ timer: DEFAULT_TIMER }),

      getCurrentWeekPlan: () => {
        const { weekPlans } = get()
        const mondayStr = toLocalISODate(getMonday(new Date()))
        const current = weekPlans.find((p) => p.weekStartDate === mondayStr)
        if (current) return current
        return weekPlans
          .filter((p) => p.weekStartDate > mondayStr)
          .sort((a, b) => a.weekStartDate.localeCompare(b.weekStartDate))[0]
      },

      getLastNSessions: (n) => {
        const { loggedSessions } = get()
        return [...loggedSessions]
          .filter((s) => s.status === 'complete')
          .sort((a, b) => new Date(b.completedAt || b.date).getTime() - new Date(a.completedAt || a.date).getTime())
          .slice(0, n)
      },

      restoreFromRemote: (data) => set(() => {
        const { plans, logs } = readAll(data.weekPlans, data.loggedSessions)
        return {
        profile: data.profile,
        weekPlans: plans,
        loggedSessions: logs,
        }
      }),

      reset: () => set({
        profile: DEFAULT_PROFILE,
        weekPlans: [],
        loggedSessions: [],
        activeSessionId: null,
        timer: DEFAULT_TIMER,
        setClock: null,
        outbox: [],
        outboxSeeded: false,
      }),
    }),
    {
      name: STORAGE_KEYS.store,
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppState>
        const { plans, logs } = readAll(p.weekPlans ?? current.weekPlans, p.loggedSessions ?? current.loggedSessions)
        return {
          ...current,
          ...p,
          weekPlans: plans,
          loggedSessions: logs,
          ...restoreTimer((p as { timer?: TimerState }).timer, (p as { setClock?: SetClock | null }).setClock ?? null),
        }
      },
      partialize: (state) => ({
        profile: state.profile,
        weekPlans: state.weekPlans,
        loggedSessions: state.loggedSessions,
        setClock: state.setClock,
        timer: state.timer,
        outbox: state.outbox,
        outboxSeeded: state.outboxSeeded,
      }),
    }
  )
)

