import { describe, expect, it } from 'vitest'
import { classifyDailyCheckInMood, filterDailyCheckIns, TrainerDailyCheckIn } from './dailyCheckins'

const records: TrainerDailyCheckIn[] = [
  { client_id: 1, name: null, email: null, portion: 'Good', sleep_hours: 7, workout_status: 'Completed', stress_level: 'Low', date: '2026-11-21' },
  { client_id: 2, name: null, email: null, portion: null, sleep_hours: null, workout_status: null, stress_level: null, date: null },
]

describe('daily check-in presentation data', () => {
  it('classifies tracked values and distinguishes missing values', () => {
    expect(classifyDailyCheckInMood('portion', 'Partly')).toBe('mid')
    expect(classifyDailyCheckInMood('sleep', 7)).toBe('good')
    expect(classifyDailyCheckInMood('workout', 'Rest day')).toBe('mid')
    expect(classifyDailyCheckInMood('stress', 'High')).toBe('bad')
    expect(classifyDailyCheckInMood('sleep', null)).toBe('empty')
  })

  it('filters clients using the selected date’s real check-in status', () => {
    expect(filterDailyCheckIns(records, 'all')).toHaveLength(2)
    expect(filterDailyCheckIns(records, 'checkedIn').map((record) => record.client_id)).toEqual([1])
    expect(filterDailyCheckIns(records, 'notCheckedIn').map((record) => record.client_id)).toEqual([2])
  })
})
