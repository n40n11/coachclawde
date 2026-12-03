import { describe, expect, it } from 'vitest'
import { clawdeArt, headbandById, HEADBANDS, readHeadband } from './avatarArt'
import { CRAB_PALETTE } from './crabArt'
import { FEEL_RATINGS } from './exerciseFeel'

const EYE = CRAB_PALETTE.E

function features(rects: ReturnType<typeof clawdeArt>) {
  return rects.filter((r) => r.fill === EYE).map((r) => `${r.x},${r.y},${r.w},${r.h}`).sort().join(' ')
}

describe('Coach Clawde avatar art', () => {
  it('draws the same art for the same headband every time', () => {
    expect(clawdeArt('blue')).toEqual(clawdeArt('blue'))
  })

  it('colours the headband rows with the chosen band and stripe', () => {
    const blue = headbandById('blue')
    const art = clawdeArt('blue')
    expect(art.filter((r) => r.y === 8 || r.y === 12).every((r) => r.fill === blue.band)).toBe(true)
    expect(art.filter((r) => r.y === 10).every((r) => r.fill === blue.stripe)).toBe(true)
  })

  it('keeps the classic headband identical to the app icon', () => {
    const art = clawdeArt('classic')
    expect(art.filter((r) => r.y === 8).every((r) => r.fill === CRAB_PALETTE.B)).toBe(true)
    expect(art.filter((r) => r.y === 10).every((r) => r.fill === CRAB_PALETTE.S)).toBe(true)
  })

  it('gives the avatar a neutral face with no mouth', () => {
    const neutral = clawdeArt('classic', 'neutral')
    expect(neutral.filter((r) => r.fill === EYE)).toHaveLength(2)
    expect(neutral.some((r) => r.y >= 16 && r.fill === EYE)).toBe(false)
  })

  it('keeps the mouth area clear at every exertion level', () => {
    for (const level of FEEL_RATINGS) {
      expect(clawdeArt('classic', level).some(r => r.fill === EYE && r.y >= 16)).toBe(false)
    }
  })

  it('gives each rating face a different expression', () => {
    const faces = FEEL_RATINGS.map((r) => features(clawdeArt('classic', r)))
    expect(new Set(faces).size).toBe(FEEL_RATINGS.length)
  })

  it('reads an unknown or missing headband as the classic one', () => {
    expect(readHeadband('teal')).toBe('classic')
    expect(readHeadband(null)).toBe('classic')
    expect(readHeadband('pink')).toBe('pink')
  })

  it('names every headband colour for screen readers', () => {
    expect(new Set(HEADBANDS.map((h) => h.label)).size).toBe(HEADBANDS.length)
    expect(HEADBANDS.every((h) => h.label.length > 0)).toBe(true)
  })
})
