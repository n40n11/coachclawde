import { describe, expect, it } from 'vitest'
import { DEMO_ATHLETES, demoAthleteProfile, demoProfilePosts, friendCountShown } from './demoAthletes'
import type { AthleteProfile } from './friends'

describe('demo athletes', () => {
  it('makes Alex and Sam friends of the demo lifter and of each other, so their feeds show', () => {
    expect(DEMO_ATHLETES.map(a => a.name)).toEqual(['Alex', 'Sam'])
    expect(demoAthleteProfile('demo')).toMatchObject({ name: 'Alex', relation: 'friend', friend_count: 2, mutual_friend_count: 1 })
    expect(demoAthleteProfile('demo-sam')).toMatchObject({ name: 'Sam', relation: 'friend', friend_count: 2, mutual_friend_count: 1 })
  })

  it('gives each demo friend their own shared workout on their profile', () => {
    for (const athlete of DEMO_ATHLETES) {
      expect(demoProfilePosts(athlete.id).map(post => post.author_id)).toEqual([athlete.id])
      expect(demoAthleteProfile(athlete.id)?.workout_count).toBe(1)
    }
    expect(demoProfilePosts('someone')).toEqual([])
  })

  it('has no profile for other ids', () => {
    expect(demoAthleteProfile('someone')).toBeUndefined()
  })
})

describe('friendCountShown', () => {
  const profile = (relation: AthleteProfile['relation'], friend_count: number): AthleteProfile =>
    ({ id: 'me', name: 'Me', friend_count, mutual_friend_count: 0, workout_count: 0, relation })

  it('counts your own profile from the same friends list as the sidebar and You', () => {
    expect(friendCountShown(profile('self', 0), [{ id: 'sam', name: 'Sam' }])).toBe(1)
  })

  it('uses the profile’s own count until your friends list has loaded', () => {
    expect(friendCountShown(profile('self', 2), undefined)).toBe(2)
  })

  it('uses the profile’s own count for other athletes', () => {
    expect(friendCountShown(profile('friend', 3), [{ id: 'sam', name: 'Sam' }])).toBe(3)
  })
})
