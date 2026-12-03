import { expect, it } from 'vitest'
import { hidesTabBar } from '../components/layout/navItems'

it('opens notifications and friend search outside the mobile tabs', () => {
  expect(['/notifications', '/friends/search'].map(hidesTabBar)).toEqual([true, true])
})
