import { expect, it } from 'vitest'
import { completedWorkoutCount, countLabel, friendsLabel, profileAction, showsActivity, splitFriends } from './athleteProfile'

const alex = { id: 'alex', name: 'Alex' }
const sam = { id: 'sam', name: 'Sam' }
const jo = { id: 'jo', name: 'Jo' }
const me = { id: 'me', name: 'Me' }

it('says one workout or friend in the singular and every other count in the plural', () => {
  expect(countLabel(1, 'workout')).toBe('1 workout')
  expect(countLabel(0, 'workout')).toBe('0 workouts')
  expect(countLabel(12, 'friend')).toBe('12 friends')
})

it('puts the mutual count in the same label as the friend count, only when there are mutual friends', () => {
  expect(friendsLabel(5, 2)).toBe('5 friends · 2 mutual')
  expect(friendsLabel(1, 0)).toBe('1 friend')
})

it('splits a friend list into friends you share and everyone else, leaving you out', () => {
  expect(splitFriends([alex, me, sam, jo], [jo, alex], 'me')).toEqual({ mutual: [alex, jo], others: [sam] })
  expect(splitFriends([alex], [], 'me')).toEqual({ mutual: [], others: [alex] })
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
