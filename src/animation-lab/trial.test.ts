import { describe, expect, it } from 'vitest'
import { advance, begin, type Trial } from './trial'

const tap = (state: Trial, now = 0) => advance(state, { type: 'primary', now })
const tick = (state: Trial, now: number) => advance(state, { type: 'tick', now })

describe('orb workout trials', () => {
  it('logs the displayed target once and waits for the athlete to start the timed hold', () => {
    const rest = tap(tap(begin('quick')))
    expect(rest.logs).toEqual([8])
    const next = tick(rest, 20000)
    expect(next.phase).toBe('lift')
    const plank = tick(tap(next, 20000), 40000)
    expect(plank.phase).toBe('ready')
    expect(tick(plank, 90000)).toBe(plank)
    const cooldown = tick(tap(plank, 90000), 120000)
    expect(tap(cooldown).phase).toBe('complete')
  })
  it('holds a rest review open after expiry until an actual count is entered', () => {
    const rest = tap(tap(begin('review')))
    expect(rest.logs).toEqual([])
    expect(tick(rest, 60000).phase).toBe('rest')
    const next = advance(rest, { type: 'adjust', reps: 6, now: 61000 })
    expect(next.logs).toEqual([6])
    expect(next.phase).toBe('lift')
  })
  it('preserves a corrected count and extended deadline during recovery', () => {
    const rest = tap(tap(begin('quick')))
    const adjusted = advance(rest, { type: 'adjust', reps: 5, now: 500 })
    const extended = advance(adjusted, { type: 'extend', now: 1000 })
    expect(extended.logs).toEqual([5])
    expect(extended.deadline).toBe(rest.deadline + 15000)
    expect(tick(extended, rest.deadline).phase).toBe('rest')
  })
  it('requires an explicit start for each deliberate set', () => {
    const ready = tap(begin('deliberate'))
    expect(ready.phase).toBe('ready')
    expect(tap(ready).phase).toBe('lift')
    expect(tick(tap(tap(ready)), 30000).phase).toBe('ready')
  })
})
