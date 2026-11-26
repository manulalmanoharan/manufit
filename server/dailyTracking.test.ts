import Database from 'better-sqlite3'
import { afterEach, describe, expect, it } from 'vitest'
import { saveDailyTracking, validEnergy } from './dailyTracking'

const db = new Database(':memory:')
db.exec(`
  CREATE TABLE daily_tracking (client_id INTEGER, date TEXT, food TEXT, sleep TEXT, stress TEXT, training TEXT, submitted_by TEXT, energy INTEGER, UNIQUE(client_id, date));
  CREATE TABLE daily_checkins (client_id INTEGER, date TEXT, portion TEXT, sleep_hours REAL, workout_status TEXT, stress_level TEXT, habit_score REAL, updated_at TEXT, UNIQUE(client_id, date));
`)
afterEach(() => { db.exec('DELETE FROM daily_tracking; DELETE FROM daily_checkins') })

describe('daily energy', () => {
  it('persists energy independently of the habit score and preserves it on legacy updates', () => {
    const values = { food: 'Good', sleep: '7.5', stress: 'Moderate', training: 'Rest day', submittedBy: 'Client' }
    saveDailyTracking(db, 1, '2025-01-01', { ...values, energy: 1 })
    saveDailyTracking(db, 1, '2025-01-01', { ...values, energy: 5 })
    expect(db.prepare('SELECT energy FROM daily_tracking').get()).toEqual({ energy: 5 })
    expect(db.prepare('SELECT habit_score FROM daily_checkins').get()).toEqual({ habit_score: 100 })
    saveDailyTracking(db, 1, '2025-01-01', values)
    expect(db.prepare('SELECT energy FROM daily_tracking').get()).toEqual({ energy: 5 })
    saveDailyTracking(db, 2, '2025-01-01', { ...values, sleep: '6.9', energy: 2 })
    expect(db.prepare('SELECT habit_score FROM daily_checkins WHERE client_id = 2').get()).toEqual({ habit_score: 75 })
    expect(db.prepare('SELECT energy FROM daily_tracking WHERE client_id = 1').get()).toEqual({ energy: 5 })
  })

  it('accepts only optional integer energy values between one and five', () => {
    for (const value of [undefined, null, 1, 5]) expect(validEnergy(value)).toBe(true)
    for (const value of [0, 6, 2.5, '3', {}, NaN]) expect(validEnergy(value)).toBe(false)
  })
})
