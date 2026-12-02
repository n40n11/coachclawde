import { describe, expect, it } from 'vitest'
import { developmentColour, muscleColour, recoveryColour } from './muscleColours'
import { NO_DATA_COLOUR, ANATOMY_COLOUR } from './coachingConfig'

describe('muscle colours', () => {
  it('runs from near-black when fresh to bright orange when fatigued', () => {
    expect(recoveryColour(0)).toBe('#080808')
    expect(recoveryColour(0.5)).toBe('#a63d00')
    expect(recoveryColour(1)).toBe('#ff8500')
  })

  it('blends continuously between stops', () => {
    expect(recoveryColour(0.125)).toBe('#2d1404')
    expect(recoveryColour(2)).toBe('#ff8500')
  })

  it('shows grey for muscles without data, never the recovered black', () => {
    expect(recoveryColour(null)).toBe(NO_DATA_COLOUR)
    expect(developmentColour(null)).toBe(NO_DATA_COLOUR)
  })

  it('colours by the selected display mode', () => {
    expect(muscleColour('recovery', { fatigueScore: 1, developmentIndex: 1 })).toBe('#ff8500')
    expect(muscleColour('development', { fatigueScore: 1, developmentIndex: 1 })).toBe('#24303a')
    expect(muscleColour('anatomy', { fatigueScore: 1, developmentIndex: null })).toBe(ANATOMY_COLOUR)
  })
})
