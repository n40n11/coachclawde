import { STORAGE_KEYS } from './storageKeys'
import { supabase } from './supabase'
import type { WorkoutPost } from './workoutFeed'

export interface AthleteSummary {
  id: string
  name: string
}

export interface AthleteProfile extends AthleteSummary {
  friend_count: number
  mutual_friend_count: number
  workout_count: number
  relation: 'self' | 'friend' | 'requested' | 'incoming' | 'none'
}

export interface AthleteWorkout extends Pick<WorkoutPost, 'session_id' | 'title' | 'duration_seconds' | 'tagged_friends'> {
  date: string
  completed_at: string
  caption: string | null
  worked_out_with: string | null
}

export type WorkoutCursor = Pick<AthleteWorkout, 'completed_at' | 'session_id'>

type JoinStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function inviteUrl(origin: string, code: string): string {
  return new URL(`/join/${code}`, origin).href
}

export function readJoinCode(path: string): string | null {
  return /^\/join\/([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})\/?$/i.exec(path)?.[1].toLowerCase() ?? null
}

export function savePendingJoin(code: string, storage?: JoinStorage): void {
  const valid = readJoinCode(`/join/${code}`)
  try {
    if (valid) (storage ?? localStorage).setItem(STORAGE_KEYS.pendingJoin, valid)
  } catch {
  }
}

export function readPendingJoin(storage?: JoinStorage): string | null {
  try {
    return readJoinCode(`/join/${(storage ?? localStorage).getItem(STORAGE_KEYS.pendingJoin)}`)
  } catch {
    return null
  }
}

export function clearPendingJoin(code: string, storage?: JoinStorage): void {
  try {
    if (readPendingJoin(storage) === code) (storage ?? localStorage).removeItem(STORAGE_KEYS.pendingJoin)
  } catch {
  }
}

function client() {
  if (!supabase) throw new Error('Friends require a connected account.')
  return supabase
}

async function rpc<T>(name: string, args?: Record<string, string | number | boolean | null>): Promise<T> {
  const { data, error } = await client().rpc(name, args)
  if (error?.code === 'P0001') throw new Error(error.message)
  if (error) throw new Error('Could not update friends or load athlete details. Please try again.')
  return data
}

export interface FriendLinkStore {
  read(): Promise<string | null>
  create(): Promise<void>
}

export async function friendLinkCode(links: FriendLinkStore): Promise<string> {
  const existing = await links.read()
  if (existing) return existing
  await links.create()
  const code = await links.read()
  if (!code) throw new Error('Could not load your invite link. Please try again.')
  return code
}

export function getFriendLink(userId: string): Promise<string> {
  return friendLinkCode({
    async read() {
      const { data, error } = await client().from('friend_links').select('code').eq('user_id', userId).maybeSingle()
      if (error) throw new Error('Could not load your invite link. Please try again.')
      return data?.code ?? null
    },
    async create() {
      const { error } = await client().from('friend_links')
        .upsert({ user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: true })
      if (error) throw new Error('Could not create an invite link. Please try again.')
    },
  })
}

export class InvalidFriendLink extends Error {
  constructor() {
    super('This invite link is invalid or belongs to you.')
  }
}

export function friendLinkOwner(code: string) {
  return rpc<string | null>('friend_link_owner', { invite_code: code })
}

export async function acceptFriendLink(code: string): Promise<AthleteSummary> {
  const { data, error } = await client().rpc('accept_friend_link', { invite_code: code })
  if (error?.code === '22P02' || error?.code === 'P0001') throw new InvalidFriendLink()
  if (error) throw new Error('Could not join your friend. Please try again.')
  return data
}

export function resetFriendLink() {
  return rpc<string>('reset_friend_link')
}

export function requestFriend(target: string) {
  return rpc<null>('request_friend', { target })
}

export function respondFriendRequest(sender: string, accept: boolean) {
  return rpc<null>('respond_friend_request', { sender, accept })
}

export function cancelFriendRequest(target: string) {
  return rpc<null>('cancel_friend_request', { target })
}

export function loadAthleteProfile(target: string) {
  return rpc<AthleteProfile | null>('athlete_profile', { target })
}

export async function loadIncomingFriendRequests(): Promise<AthleteSummary[]> {
  const { data, error } = await client().rpc('incoming_friend_requests')
  if (error) throw new Error('Could not load friend requests. Please try again.')
  return data ?? []
}

export function loadAthleteFriends(target: string) {
  return rpc<AthleteSummary[]>('athlete_friends', { target })
}

export function loadAthleteWorkouts(target: string, before: WorkoutCursor | null = null, limit = 20) {
  return rpc<AthleteWorkout[]>('athlete_workouts', {
    target, before_at: before?.completed_at ?? null, before_id: before?.session_id ?? null, page_size: limit,
  })
}

export function loadAthleteActivity(target: string, since: string) {
  return rpc<{ date: string; count: number }[]>('athlete_activity', { target, since })
}

export const INVITE_TEXT = "Join me on Coach Clawde so we can see each other's workouts."

export interface InviteShare {
  title: string
  text: string
  url: string
}

export interface ShareTarget {
  share?: (data: InviteShare) => Promise<void>
  clipboard?: { writeText: (text: string) => Promise<void> }
}

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed'

export function inviteShare(url: string): InviteShare {
  return { title: 'Coach Clawde', text: INVITE_TEXT, url }
}

export async function shareInvite(data: InviteShare, target: ShareTarget): Promise<ShareOutcome> {
  if (target.share) {
    try {
      await target.share(data)
      return 'shared'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
    }
  }
  try {
    if (!target.clipboard) return 'failed'
    await target.clipboard.writeText(`${data.text} ${data.url}`)
    return 'copied'
  } catch {
    return 'failed'
  }
}

export function deviceShareTarget(): ShareTarget {
  return {
    share: typeof navigator.share === 'function' ? (data) => navigator.share(data) : undefined,
    clipboard: navigator.clipboard,
  }
}

export function joinHeading(name: string | null): string {
  return `Join ${name ?? 'your friend'} on Coach Clawde`
}

export type PendingJoinOutcome = { joined: string } | { invalid: true } | null

export async function finishPendingJoin(deps: {
  read: () => string | null
  accept: (code: string) => Promise<AthleteSummary>
  clear: (code: string) => void
}): Promise<PendingJoinOutcome> {
  const code = deps.read()
  if (!code) return null
  try {
    const friend = await deps.accept(code)
    deps.clear(code)
    return { joined: friend.name }
  } catch (e) {
    if (!(e instanceof InvalidFriendLink)) return null
    deps.clear(code)
    return { invalid: true }
  }
}

export interface AthleteSearchResult extends AthleteSummary {
  username: string
  relation: 'requested' | 'incoming' | 'none'
}

export function findAthletes(prefix: string) {
  return rpc<AthleteSearchResult[]>('find_athletes', { prefix })
}

export function requestByUsername(athlete: AthleteSearchResult) {
  return rpc<null>('request_by_username', { handle: athlete.username, target: athlete.id })
}

export async function ownUsername(userId: string) {
  const { data, error } = await client().from('athlete_usernames').select('username').eq('athlete_id', userId).single()
  if (error) throw error
  return data.username as string
}

export async function changeUsername(userId: string, username: string) {
  const { error } = await client().from('athlete_usernames').update({ username }).eq('athlete_id', userId).select('username').single()
  if (error?.code === '23505') throw new Error('That username is already taken.')
  if (error) throw new Error('Could not save your username.')
}

export function searchPrefix(query: string): string {
  return query.trim().replace(/^@/, '').toLowerCase()
}

export function matchingFriends(friends: AthleteSummary[] | undefined, query: string): AthleteSummary[] {
  const prefix = searchPrefix(query)
  if (Array.from(prefix).length < 2) return []
  return (friends ?? []).filter(friend => friend.name.toLowerCase().includes(prefix))
}
