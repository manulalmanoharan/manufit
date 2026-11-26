import Database from 'better-sqlite3'
import { afterEach } from 'vitest'
import { describe, expect, it } from 'vitest'
import { progressPhotoExtension, saveMonthlyProgress, validMeasurement, validProgressDate } from './monthlyProgressStorage'

const db = new Database(':memory:')
db.exec(`CREATE TABLE monthly_tracking (
  client_id INTEGER, date TEXT, weight REAL, weight_unit TEXT, waist REAL, waist_unit TEXT,
  chest REAL, hips REAL, arms REAL, thighs REAL, calf REAL, neck REAL, photos TEXT,
  UNIQUE(client_id, date)
)`)
afterEach(() => db.exec('DELETE FROM monthly_tracking'))

describe('monthly progress validation', () => {
  it('accepts real calendar dates only', () => {
    expect(validProgressDate('2026-02-28')).toBe(true)
    expect(validProgressDate('2026-02-30')).toBe(false)
    expect(validProgressDate('2026-2-03')).toBe(false)
  })

  it('validates positive measurements and optional blanks', () => {
    expect(validMeasurement(76.5)).toBe(true)
    expect(validMeasurement(null, true)).toBe(true)
    expect(validMeasurement(0)).toBe(false)
    expect(validMeasurement('76.5')).toBe(false)
  })

  it('checks image bytes against the declared private upload type', () => {
    expect(progressPhotoExtension('image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0x00]))).toBe('jpg')
    expect(progressPhotoExtension('image/jpeg', Buffer.from('not a jpeg'))).toBeNull()
    expect(progressPhotoExtension('image/svg+xml', Buffer.from('<svg />'))).toBeNull()
  })

  it('saves new fields and preserves legacy photo metadata when updating an entry', () => {
    const values = {
      weight: 75, weightUnit: 'kg' as const, waist: 88, waistUnit: 'cm' as const,
      chest: 100, hips: 96, arms: 33, thighs: 58, calf: 39, neck: 37,
    }
    db.prepare(`INSERT INTO monthly_tracking (client_id,date,weight,weight_unit,waist,waist_unit,photos)
      VALUES (1,'2026-01-01',80,'kg',90,'cm','[{"label":"Front","file_ref":"legacy"}]')`).run()
    saveMonthlyProgress(db, 1, '2026-01-01', values)
    expect(db.prepare('SELECT weight, waist, calf, neck, photos FROM monthly_tracking WHERE client_id = 1').get()).toEqual({
      weight: 75, waist: 88, calf: 39, neck: 37, photos: '[{"label":"Front","file_ref":"legacy"}]',
    })
    saveMonthlyProgress(db, 2, '2026-01-01', values)
    expect(db.prepare('SELECT client_id FROM monthly_tracking WHERE client_id = 2').get()).toEqual({ client_id: 2 })
  })
})
