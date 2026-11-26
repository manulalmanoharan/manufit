import { describe, expect, it } from 'vitest'
import { convertBodyMeasurement, convertMeasurementFields, convertWeight, monthDate } from './measurements'

describe('monthly measurement conversions', () => {
  it('converts and rounds weight and body measurements', () => {
    expect(convertWeight(70, 'kg', 'lb')).toBe(154.3)
    expect(convertWeight(154.3, 'lb', 'kg')).toBe(70)
    expect(convertBodyMeasurement(100, 'cm', 'in')).toBe(39.4)
    expect(convertBodyMeasurement(39.4, 'in', 'cm')).toBe(100.1)
  })

  it('converts all entered values but leaves empty optional measurements empty', () => {
    expect(convertMeasurementFields({ weight: '70', waist: '100', chest: '' }, 'cm', 'in')).toEqual({
      weight: '27.6', waist: '39.4', chest: '',
    })
  })

  it('clamps month navigation to the last valid calendar day', () => {
    expect(monthDate('2026-01-31', 1)).toBe('2026-02-28')
    expect(monthDate('2024-01-31', 1)).toBe('2024-02-29')
  })
})
