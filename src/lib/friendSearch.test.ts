import { expect, it } from 'vitest'
import { matchingFriends, searchPrefix } from './friends'

const friends = [{ id: '1', name: 'Sam Taylor' }, { id: '2', name: 'Alex Kim' }, { id: '3', name: 'Samira Ali' }]

it('finds existing friends whose name contains the search, ignoring case and a leading @', () => {
  expect(matchingFriends(friends, 'SAM').map(f => f.id)).toEqual(['1', '3'])
  expect(matchingFriends(friends, '@kim').map(f => f.id)).toEqual(['2'])
  expect(matchingFriends(friends, '  taylor ').map(f => f.id)).toEqual(['1'])
})

it('finds no friends for a search shorter than two characters or while the friends list loads', () => {
  expect(matchingFriends(friends, 's')).toEqual([])
  expect(matchingFriends(undefined, 'sam')).toEqual([])
})

it('normalises a search the same way for friends and new athletes', () => {
  expect(searchPrefix('  @SaM ')).toBe('sam')
})
