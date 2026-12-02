import { describe, expect, it } from 'vitest'
import { exerciseMetadata, loadAtOrBelow, loadBelow, toKg } from './exerciseLoad'

describe('exercise load normalisation', () => {
  it('normalises 100 lb to 45.359237 kg (AT-02)', () => {
    expect(toKg(100, 'lb')).toBeCloseTo(45.359237, 9)
    expect(toKg(60, 'kg')).toBe(60)
  })

  it('keeps dumbbells per hand (AT-03)', () => {
    const m = exerciseMetadata('Dumbbell Bench Press')
    expect(m.loadSemantics).toBe('per_hand')
    expect(m.equipmentType).toBe('dumbbell')
    expect(loadAtOrBelow(m, 21)).toBe(20)
  })

  it('classifies common gym names', () => {
    expect(exerciseMetadata('Back Squat')).toMatchObject({ equipmentType: 'barbell', loadSemantics: 'total_external', autoLoadSupported: true })
    expect(exerciseMetadata('Romanian Deadlift')).toMatchObject({ equipmentType: 'barbell', autoLoadSupported: true })
    expect(exerciseMetadata('Goblet Squat')).toMatchObject({ equipmentType: 'dumbbell', loadSemantics: 'total_external' })
    expect(exerciseMetadata('Lat Pulldown')).toMatchObject({ loadSemantics: 'machine_stack', requiresEquipmentKey: true })
    expect(exerciseMetadata('Cable Row')).toMatchObject({ equipmentType: 'cable', loadSemantics: 'machine_stack' })
    expect(exerciseMetadata('Kettlebell Swing')).toMatchObject({ equipmentType: 'kettlebell', loadSemantics: 'total_external' })
    expect(exerciseMetadata('Assisted Pull-Up')).toMatchObject({ loadSemantics: 'assistance', autoLoadSupported: false })
    expect(exerciseMetadata('Weighted Pull-Up')).toMatchObject({ loadSemantics: 'added_weight', autoLoadSupported: false })
    expect(exerciseMetadata('Push-Up')).toMatchObject({ loadSemantics: 'bodyweight', autoLoadSupported: false })
    expect(exerciseMetadata('Resistance Band Row')).toMatchObject({ autoLoadSupported: false })
    expect(exerciseMetadata('Plank')).toMatchObject({ autoLoadSupported: false })
    expect(exerciseMetadata('Smith Machine Squat')).toMatchObject({ autoLoadSupported: false })
    expect(exerciseMetadata('Air Squat')).toMatchObject({ loadSemantics: 'bodyweight', autoLoadSupported: false })
    expect(exerciseMetadata('Barbell Lunge')).toMatchObject({ equipmentType: 'barbell', autoLoadSupported: true })
    expect(exerciseMetadata('Turkish Get-Up')).toMatchObject({ loadSemantics: 'other', autoLoadSupported: false })
  })

  it('treats variants as different exercises but ignores case and spacing', () => {
    expect(exerciseMetadata(' barbell  bench press ').exerciseId).toBe(exerciseMetadata('Barbell Bench Press').exerciseId)
    expect(exerciseMetadata('Incline Barbell Bench Press').exerciseId).not.toBe(exerciseMetadata('Barbell Bench Press').exerciseId)
  })

  it('rounds down on the barbell grid and never up to the bar', () => {
    const m = exerciseMetadata('Barbell Bench Press')
    expect(loadAtOrBelow(m, 57.142857)).toBe(55)
    expect(loadAtOrBelow(m, 60)).toBe(60)
    expect(loadAtOrBelow(m, 15)).toBeNull()
    expect(loadBelow(m, 60)).toBe(57.5)
    expect(loadBelow(m, 20)).toBeNull()
  })

  it('uses an lb plate grid converted to kg without premature rounding', () => {
    const m = exerciseMetadata('Barbell Back Squat', 'lb')
    expect(loadAtOrBelow(m, 61)).toBeCloseTo(130 * 0.45359237, 9)
    expect(loadAtOrBelow(m, 20)).toBeNull()
  })

  it('uses the kettlebell sizes', () => {
    expect(loadAtOrBelow(exerciseMetadata('Kettlebell Swing'), 19)).toBe(16)
  })
})
