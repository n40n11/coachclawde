import { expect, it } from 'vitest'
import { getRestFrame } from './scenario'

it('keeps the last second visible until the simulated rest deadline', () => {
  expect(getRestFrame(15_000, 14_950)).toEqual({ seconds: 1, expired: false })
})

it('expires simulated rest even when frames were skipped', () => {
  expect(getRestFrame(15_000, 16_200)).toEqual({ seconds: 0, expired: true })
})
