export type DailyCheckInMoodKind = 'portion' | 'sleep' | 'workout' | 'stress'
export type DailyCheckInMood = 'good' | 'mid' | 'bad' | 'empty'
export type DailyCheckInFilter = 'all' | 'checkedIn' | 'notCheckedIn'

export type TrainerDailyCheckIn = {
  client_id: number
  name: string | null
  email: string | null
  portion: string | null
  sleep_hours: number | null
  workout_status: string | null
  stress_level: string | null
  date: string | null
}

export function classifyDailyCheckInMood(kind: DailyCheckInMoodKind, value: string | number | null): DailyCheckInMood {
  if (value === null || value === '') return 'empty'
  const normalized = String(value).toLowerCase()
  if (kind === 'portion') return normalized === 'good' ? 'good' : normalized === 'partly' || normalized === 'average' ? 'mid' : 'bad'
  if (kind === 'sleep') return Number(value) >= 7 ? 'good' : Number(value) >= 6 ? 'mid' : 'bad'
  if (kind === 'workout') return normalized === 'completed' ? 'good' : normalized === 'rest day' ? 'mid' : 'bad'
  return normalized === 'low' ? 'good' : normalized === 'medium' || normalized === 'moderate' ? 'mid' : 'bad'
}

export function filterDailyCheckIns(records: TrainerDailyCheckIn[], filter: DailyCheckInFilter) {
  if (filter === 'checkedIn') return records.filter((record) => Boolean(record.date))
  if (filter === 'notCheckedIn') return records.filter((record) => !record.date)
  return records
}
