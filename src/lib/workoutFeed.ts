import { supabase } from './supabase'
import type { LoggedSession, WorkoutCompanions } from '../types'

export interface WorkoutPost {
  author_id: string
  session_id: string
  author_name: string
  title: string
  caption: string
  duration_seconds: number | null
  created_at: string
  worked_out_with: string
  tagged_friends: WorkoutCompanions['friends']
}

interface Friendship {
  user_a: string
  user_b: string
  name_a: string
  name_b: string
}

export const FEED_CAPTION_LIMIT = 280
export const WORKOUT_COMPANION_LIMIT = 160
export const WORKOUT_POSTS_CHANGED = 'workout-posts-changed'

export function companionNames(companions: WorkoutCompanions): string {
  const names = companions.friends.map(({ name }) => name)
  if (companions.others) names.push(companions.others)
  return names.join(', ')
}

function client() {
  if (!supabase) throw new Error('The feed requires a connected account.')
  return supabase
}

export async function loadWorkoutPosts(signal: AbortSignal): Promise<WorkoutPost[]> {
  const { data, error } = await client().from('workout_posts')
    .select('author_id, session_id, author_name, title, caption, duration_seconds, created_at, worked_out_with, tagged_friends')
    .order('created_at', { ascending: false }).order('author_id').order('session_id')
    .limit(50).abortSignal(signal)
  if (error) throw error
  return data
}

export function workoutPostDetails(session: LoggedSession) {
  const elapsed = session.substitute
    ? session.substitute.minutes * 60_000
    : Date.parse(session.completedAt ?? '') - Date.parse(session.startedAt)

  return {
    title: (session.substitute?.activity || session.title).trim().slice(0, 160) || 'Workout',
    durationSeconds: Number.isFinite(elapsed) && elapsed >= 0 ? Math.round(elapsed / 1000) : null,
  }
}

export function buildWorkoutPost(authorName: string, session: LoggedSession, caption: string): NonNullable<LoggedSession['feedPost']> {
  return {
    ...workoutPostDetails(session),
    authorName: authorName.trim().slice(0, 100) || 'Athlete',
    caption: caption.trim().slice(0, FEED_CAPTION_LIMIT),
  }
}

export async function publishWorkout(authorId: string, authorName: string, session: LoggedSession, caption: string, companions: WorkoutCompanions) {
  const post = buildWorkoutPost(authorName, session, caption)
  const { error } = await client().from('workout_posts').insert({
    author_id: authorId,
    session_id: session.id,
    author_name: post.authorName,
    title: post.title,
    duration_seconds: post.durationSeconds,
    caption: post.caption,
    tagged_friends: companions.friends.map(({ id }) => ({ id })),
    worked_out_with: companions.others.trim(),
  })
  if (error?.code === '23505') throw new Error('This workout is already in the feed.')
  if (error?.code === '42501' || error?.code === '23503') {
    throw new Error('This workout has not synced yet. Try again once it has synced.')
  }
  if (error) throw new Error('Could not share this workout. Please try again.')
}

export async function removeWorkoutPost(post: WorkoutPost) {
  const { error } = await client().from('workout_posts').delete()
    .eq('author_id', post.author_id).eq('session_id', post.session_id)
  if (error) throw error
}

export async function getFriendInvite(userId: string): Promise<string> {
  const { error: createError } = await client().from('feed_invites')
    .upsert({ user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: true })
  if (createError) throw createError
  const { data, error } = await client().from('feed_invites').select('code').eq('user_id', userId).single()
  if (error) throw error
  return data.code
}

export async function loadFriends(): Promise<Friendship[]> {
  const { data, error } = await client().from('feed_friends').select('user_a, user_b, name_a, name_b')
  if (error) throw error
  return data
}

export async function connectFriend(code: string) {
  const { error } = await client().rpc('connect_feed_friend', { invite_code: code.trim() })
  if (error?.code === '22P02' || error?.code === 'P0001') {
    throw new Error('Check the invite code. It may have already been used.')
  }
  if (error) throw new Error('Could not connect. Please try again.')
}

export async function removeFriend(userA: string, userB: string) {
  const { error } = await client().from('feed_friends').delete().eq('user_a', userA).eq('user_b', userB)
  if (error) throw new Error('Could not remove this friend. Please try again.')
}
