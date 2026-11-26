import type Database from 'better-sqlite3'

export function validEnergy(value: unknown): value is number | null | undefined {
  return value == null || (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5)
}

export function saveDailyTracking(db: Database.Database, clientId: number, date: string, values: { food: string; sleep: string; stress: string; training: string; submittedBy: string; energy?: number | null }) {
  const { food, sleep, stress, training, submittedBy, energy } = values
  const sleepHours = Number(sleep.match(/\d+(?:\.\d+)?/)?.[0] ?? 0)
  const habitScore = (food.toLowerCase() === 'good' ? 25 : 0)
    + (sleepHours >= 7 ? 25 : 0)
    + (['completed', 'rest day'].includes(training.toLowerCase()) ? 25 : 0)
    + (['low', 'moderate'].includes(stress.toLowerCase()) ? 25 : 0)
  db.transaction(() => {
    db.prepare(`INSERT INTO daily_tracking (client_id, date, food, sleep, stress, training, submitted_by, energy) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(client_id, date) DO UPDATE SET food=excluded.food, sleep=excluded.sleep, stress=excluded.stress, training=excluded.training, submitted_by=excluded.submitted_by, energy=COALESCE(excluded.energy, daily_tracking.energy)`)
      .run(clientId, date, food, sleep, stress, training, submittedBy, energy ?? null)
    db.prepare(`INSERT INTO daily_checkins (client_id, date, portion, sleep_hours, workout_status, stress_level, habit_score, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(client_id, date) DO UPDATE SET portion=excluded.portion, sleep_hours=excluded.sleep_hours, workout_status=excluded.workout_status, stress_level=excluded.stress_level, habit_score=excluded.habit_score, updated_at=CURRENT_TIMESTAMP`)
      .run(clientId, date, food, sleepHours, training, stress, habitScore)
  })()
}
