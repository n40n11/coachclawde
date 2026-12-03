import { describe, expect, it } from 'vitest'
import { HOME_SCREEN_FLAG, isAppleMobile, needsHomeScreenRecord, suggestsHomeScreenApp } from './homeScreen'

const used = { [HOME_SCREEN_FLAG]: true }

it('recognises iPhones and iPads, including iPads that report a Mac', () => {
  expect(isAppleMobile({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5 })).toBe(true)
  expect(isAppleMobile({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 5 })).toBe(true)
  expect(isAppleMobile({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 0 })).toBe(false)
  expect(isAppleMobile({ userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9)', platform: 'Linux armv8l', maxTouchPoints: 5 })).toBe(false)
})

describe('remembering that the athlete uses the Home Screen app', () => {
  it('records it the first time the app runs from the Home Screen', () => {
    expect(needsHomeScreenRecord({ appleMobile: true, standalone: true, metadata: {} })).toBe(true)
    expect(needsHomeScreenRecord({ appleMobile: false, standalone: true, metadata: undefined })).toBe(true)
  })

  it('records nothing in a browser tab or once already recorded', () => {
    expect(needsHomeScreenRecord({ appleMobile: true, standalone: false, metadata: {} })).toBe(false)
    expect(needsHomeScreenRecord({ appleMobile: true, standalone: true, metadata: used })).toBe(false)
  })
})

describe('pointing an iPhone athlete in Safari back to their Home Screen app', () => {
  it('suggests it in Safari when their account has used the Home Screen app', () => {
    expect(suggestsHomeScreenApp({ appleMobile: true, standalone: false, metadata: used })).toBe(true)
  })

  it('stays quiet in the app itself, off Apple devices, or without a Home Screen app', () => {
    expect(suggestsHomeScreenApp({ appleMobile: true, standalone: true, metadata: used })).toBe(false)
    expect(suggestsHomeScreenApp({ appleMobile: false, standalone: false, metadata: used })).toBe(false)
    expect(suggestsHomeScreenApp({ appleMobile: true, standalone: false, metadata: {} })).toBe(false)
  })
})
