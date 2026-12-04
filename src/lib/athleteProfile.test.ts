import { expect, it } from 'vitest'
import { completedWorkoutCount, countLabel, mutualLabel, profileAction, showsActivity, markMutualFriends } from './athleteProfile'

const alex = { id: 'alex', name: 'Alex' }
const sam = { id: 'sam', name: 'Sam' }
const jo = { id: 'jo', name: 'Jo' }
const me = { id: 'me', name: 'Me' }

it('says one workout or friend in the singular and every other count in the plural', () => {
  expect(countLabel(1, 'workout')).toBe('1 workout')
  expect(countLabel(0, 'workout')).toBe('0 workouts')
  expect(countLabel(12, 'friend')).toBe('12 friends')
})

it('names the mutual friend count only when there are mutual friends', () => {
  expect(mutualLabel(2)).toBe('2 mutual')
  expect(mutualLabel(0)).toBe('')
})

it('lists you first, marked as you, then friends you share, each marked mutual, then everyone else', () => {
  expect(markMutualFriends([sam, me, jo, alex], [alex, jo], 'me')).toEqual([
    { ...me, mutual: false, you: true },
    { ...jo, mutual: true, you: false }, { ...alex, mutual: true, you: false }, { ...sam, mutual: false, you: false },
  ])
  expect(markMutualFriends([alex], [], 'me')).toEqual([{ ...alex, mutual: false, you: false }])
})

it('offers to add a stranger, shows a sent request as pending and asks you to answer an incoming one', () => {
  expect(profileAction('none')).toBe('add')
  expect(profileAction(undefined)).toBe('add')
  expect(profileAction('requested')).toBe('requested')
  expect(profileAction('incoming')).toBe('respond')
  expect(profileAction('friend')).toBeNull()
  expect(profileAction('self')).toBeNull()
})

it('shows activities only on your own profile and your friends’ profiles', () => {
  expect(showsActivity('self')).toBe(true)
  expect(showsActivity('friend')).toBe(true)
  for (const relation of ['none', 'requested', 'incoming', undefined] as const) expect(showsActivity(relation)).toBe(false)
})

it('counts only finished workouts on your own profile', () => {
  expect(completedWorkoutCount([{ status: 'complete' }, { status: 'in-progress' }, { status: 'complete' }])).toBe(2)
})
