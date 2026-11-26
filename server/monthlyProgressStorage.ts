import type Database from 'better-sqlite3'

const PHOTO_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export function validProgressDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function progressPhotoExtension(contentType: string, buffer: Buffer) {
  if (contentType === 'image/jpeg' && buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return PHOTO_TYPES[contentType]
  if (contentType === 'image/png' && buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return PHOTO_TYPES[contentType]
  if (contentType === 'image/webp' && buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return PHOTO_TYPES[contentType]
  return null
}

export function validMeasurement(value: unknown, optional = false): value is number | null {
  if (optional && value === null) return true
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

export type MonthlyProgressValues = {
  weight: number
  weightUnit: 'kg' | 'lb'
  waist: number
  waistUnit: 'cm' | 'in'
  chest: number | null
  hips: number | null
  arms: number | null
  thighs: number | null
  calf: number | null
  neck: number | null
}

export function saveMonthlyProgress(db: Database.Database, clientId: number, date: string, values: MonthlyProgressValues) {
  db.prepare(`INSERT INTO monthly_tracking (client_id,date,weight,weight_unit,waist,waist_unit,chest,hips,arms,thighs,calf,neck,photos)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?, '[]')
    ON CONFLICT(client_id,date) DO UPDATE SET weight=excluded.weight,weight_unit=excluded.weight_unit,waist=excluded.waist,waist_unit=excluded.waist_unit,
      chest=excluded.chest,hips=excluded.hips,arms=excluded.arms,thighs=excluded.thighs,calf=excluded.calf,neck=excluded.neck`)
    .run(clientId, date, values.weight, values.weightUnit, values.waist, values.waistUnit, values.chest, values.hips,
      values.arms, values.thighs, values.calf, values.neck)
}
