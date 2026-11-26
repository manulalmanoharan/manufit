export type WeightUnit = 'kg' | 'lb'
export type BodyUnit = 'cm' | 'in'

const POUNDS_PER_KILOGRAM = 2.2046226218

function rounded(value: number) {
  return Number(value.toFixed(1))
}

export function convertWeight(value: number, from: WeightUnit, to: WeightUnit) {
  if (from === to) return value
  return rounded(from === 'kg' ? value * POUNDS_PER_KILOGRAM : value / POUNDS_PER_KILOGRAM)
}

export function convertBodyMeasurement(value: number, from: BodyUnit, to: BodyUnit) {
  if (from === to) return value
  return rounded(from === 'cm' ? value / 2.54 : value * 2.54)
}

export function convertMeasurementFields(values: Record<string, string>, from: WeightUnit | BodyUnit, to: WeightUnit | BodyUnit) {
  return Object.fromEntries(Object.entries(values).map(([field, value]) => {
    if (!value) return [field, value]
    const number = Number(value)
    if (!Number.isFinite(number)) return [field, value]
    let converted = number
    if (from === 'kg' && to === 'lb') converted = convertWeight(number, 'kg', 'lb')
    else if (from === 'lb' && to === 'kg') converted = convertWeight(number, 'lb', 'kg')
    else if (from === 'cm' && to === 'in') converted = convertBodyMeasurement(number, 'cm', 'in')
    else if (from === 'in' && to === 'cm') converted = convertBodyMeasurement(number, 'in', 'cm')
    return [field, String(converted)]
  }))
}

export function monthDate(date: string, delta: number) {
  const [year, month, day] = date.split('-').map(Number)
  const shifted = new Date(year, month - 1 + delta, 1)
  const lastDay = new Date(shifted.getFullYear(), shifted.getMonth() + 1, 0).getDate()
  shifted.setDate(Math.min(day, lastDay))
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}-${String(shifted.getDate()).padStart(2, '0')}`
}
