import { supabase } from './supabase'
import { formatWeight, type WeightUnit } from './units'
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
  show_details?: boolean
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

export async function loadWorkoutPosts(signal: AbortSignal, authorId?: string): Promise<WorkoutPost[]> {
  const posts = client().from('workout_posts')
    .select('author_id, session_id, author_name, title, caption, duration_seconds, created_at, worked_out_with, tagged_friends, show_details')
  const { data, error } = await (authorId ? posts.eq('author_id', authorId) : posts)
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

export function buildWorkoutPost(authorName: string, session: LoggedSession, caption: string, showDetails = true): NonNullable<LoggedSession['feedPost']> {
  return {
    ...workoutPostDetails(session),
    authorName: authorName.trim().slice(0, 100) || 'Athlete',
    caption: caption.trim().slice(0, FEED_CAPTION_LIMIT),
    showDetails,
  }
}

export interface SharedSet {
  weight_kg?: number
  reps?: number
  seconds?: number
}

function formatSeconds(seconds: number): string {
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function formatSharedSet(set: SharedSet, unit: WeightUnit): string {
  const weight = set.weight_kg ? formatWeight(set.weight_kg, unit) : ''
  if (set.seconds) return [weight, formatSeconds(set.seconds)].filter(Boolean).join(' · ')
  if (set.reps === undefined) return weight || 'Done'
  return weight ? `${weight} × ${set.reps}` : `${set.reps} ${set.reps === 1 ? 'rep' : 'reps'}`
}

export async function publishWorkout(authorId: string, authorName: string, session: LoggedSession, caption: string, companions: WorkoutCompanions, showDetails = true) {
  const post = buildWorkoutPost(authorName, session, caption, showDetails)
  const { error } = await client().from('workout_posts').insert({
    author_id: authorId,
    session_id: session.id,
    author_name: post.authorName,
    title: post.title,
    duration_seconds: post.durationSeconds,
    caption: post.caption,
    tagged_friends: companions.friends.map(({ id }) => ({ id })),
    worked_out_with: companions.others.trim(),
    show_details: showDetails,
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

export async function loadFriends(): Promise<Friendship[]> {
  const { data, error } = await client().from('feed_friends').select('user_a, user_b, name_a, name_b')
  if (error) throw error
  return data
}

export async function removeFriend(userA: string, userB: string) {
  const { error } = await client().from('feed_friends').delete().eq('user_a', userA).eq('user_b', userB)
  if (error) throw new Error('Could not remove this friend. Please try again.')
}

export interface PostChanges {
  caption: string
  showDetails: boolean
}

export async function editPost(post: WorkoutPost, changes: PostChanges) {
  const { error } = await client().from('workout_posts').update({ caption: changes.caption.trim(), show_details: changes.showDetails })
    .eq('author_id', post.author_id).eq('session_id', post.session_id).select('session_id').single()
  if (error) throw error
}

export interface SharedWorkout {
  title: string
  date: string
  duration_seconds: number | null
  exercises: { name: string; sets: number; details?: SharedSet[] }[]
}

export async function loadSharedWorkout(author: string, workout: string): Promise<SharedWorkout | null> {
  const { data, error } = await client().rpc('shared_workout_summary', { author, workout })
  if (error) throw error
  return data
}
