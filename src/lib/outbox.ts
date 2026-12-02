import type { LoggedSession, UserProfile, WeekPlan } from '../types'


export type OutboxCollection = 'profile' | 'plans' | 'sessions'

export interface OutboxEntry {
  collection: OutboxCollection
  id: string
  op: 'upsert' | 'delete'
  seq: number
}

export interface SyncedData {
  profile: UserProfile
  weekPlans: WeekPlan[]
  loggedSessions: LoggedSession[]
}

export interface RemoteData {
  profile: UserProfile | null
  weekPlans: WeekPlan[]
  loggedSessions: LoggedSession[]
}

export interface Pusher {
  profile: (p: UserProfile) => Promise<void>
  plan: (p: WeekPlan) => Promise<void>
  session: (s: LoggedSession) => Promise<void>
  deleteSession: (id: string) => Promise<void>
}

export const PROFILE_ID = 'profile'

let counter = 0
const nextSeq = () => Date.now() * 1000 + (counter++ % 1000)

export function recordChange(outbox: OutboxEntry[], collection: OutboxCollection, id: string, op: OutboxEntry['op']): OutboxEntry[] {
  return [...outbox.filter((e) => !(e.collection === collection && e.id === id)), { collection, id, op, seq: nextSeq() }]
}

export function seedOutbox(local: SyncedData, remote: RemoteData): OutboxEntry[] {
  let out: OutboxEntry[] = []
  const remotePlans = new Set(remote.weekPlans.map((p) => p.id))
  const remoteLogs = new Set(remote.loggedSessions.map((s) => s.id))
  for (const p of local.weekPlans) if (!remotePlans.has(p.id)) out = recordChange(out, 'plans', p.id, 'upsert')
  for (const s of local.loggedSessions) if (!remoteLogs.has(s.id)) out = recordChange(out, 'sessions', s.id, 'upsert')
  if (!remote.profile) out = recordChange(out, 'profile', PROFILE_ID, 'upsert')
  return out
}

function mergeRecords<T extends { id: string }>(local: T[], remote: T[], pending: Map<string, OutboxEntry['op']>): T[] {
  const localById = new Map(local.map((r) => [r.id, r]))
  const merged: T[] = []
  for (const r of remote) {
    const op = pending.get(r.id)
    if (op === 'delete') continue
    merged.push(op === 'upsert' ? localById.get(r.id) ?? r : r)
  }
  const remoteIds = new Set(remote.map((r) => r.id))
  for (const r of local) if (pending.get(r.id) === 'upsert' && !remoteIds.has(r.id)) merged.push(r)
  return merged
}

export function mergeRemote(local: SyncedData, outbox: OutboxEntry[], remote: RemoteData): SyncedData {
  const pending = (c: OutboxCollection) => new Map(outbox.filter((e) => e.collection === c).map((e) => [e.id, e.op]))
  const profilePending = outbox.some((e) => e.collection === 'profile')
  return {
    profile: profilePending || !remote.profile ? local.profile : remote.profile,
    weekPlans: mergeRecords(local.weekPlans, remote.weekPlans, pending('plans')),
    loggedSessions: mergeRecords(local.loggedSessions, remote.loggedSessions, pending('sessions')),
  }
}

export function oneAtATime<A extends unknown[], T>(run: (...args: A) => Promise<T>): (...args: A) => Promise<T> {
  let last: Promise<unknown> = Promise.resolve()
  return (...args) => {
    const go = () => run(...args)
    const next = last.then(go, go)
    last = next.catch(() => {})
    return next
  }
}

export async function flushOutbox(outbox: OutboxEntry[], data: SyncedData, push: Pusher): Promise<OutboxEntry[]> {
  const left: OutboxEntry[] = []
  for (const e of outbox) {
    try {
      if (e.collection === 'profile') await push.profile(data.profile)
      else if (e.collection === 'plans') {
        const p = data.weekPlans.find((x) => x.id === e.id)
        if (p) await push.plan(p)
      } else if (e.op === 'delete') await push.deleteSession(e.id)
      else {
        const s = data.loggedSessions.find((x) => x.id === e.id)
        if (s) await push.session(s)
      }
    } catch {
      left.push(e)
    }
  }
  return left
}
