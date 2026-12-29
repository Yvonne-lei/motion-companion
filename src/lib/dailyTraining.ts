export function localDateKey(timestamp = Date.now()): string {
  const date = new Date(timestamp)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const QUOTES = [
  '今天的一小步，也是进步。',
  '跟着自己的节奏，慢慢变强。',
  '给身体一点时间，也给自己一点耐心。',
  '不必一次做完，开始就很好。',
  '每一次认真练习，都算数。',
  '照顾好今天的自己。',
  '保持呼吸，找到你的节奏。',
  '今天，给自己留一点运动的时间。',
]

export function dailyQuote(timestamp = Date.now()): string {
  const date = new Date(timestamp)
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000)
  return QUOTES[((day % QUOTES.length) + QUOTES.length) % QUOTES.length]
}

export type WorkoutRecord = {
  id: string
  createdAt: number
  completed: boolean
  rounds: number
  exercises: number
  reps: number
  duration: number
  calories: number
  bodyFeeling: string
  score: number
  musicTitle: string | null
  sessionIds?: string[]
  holdSeconds?: number
}

// Old session records migrate into one entry per local calendar day.
// Session IDs make retries idempotent, including after a previous migration.
export function mergeDailyWorkouts(records: WorkoutRecord[]): WorkoutRecord[] {
  const days = new Map<string, WorkoutRecord>()
  for (const record of [...records].sort((a, b) => a.createdAt - b.createdAt)) {
    if (!Number.isFinite(record.createdAt) || !Number.isFinite(record.duration)
      || record.duration < 0 || !(record.duration > 0 || record.exercises > 0)) continue
    const key = localDateKey(record.createdAt)
    const ids = record.sessionIds ?? [record.id]
    const previous = days.get(key)
    if (previous && ids.some((id) => previous.sessionIds!.includes(id))) continue
    days.set(key, previous ? {
      ...record, id: key, sessionIds: [...previous.sessionIds!, ...ids],
      duration: previous.duration + record.duration,
      exercises: previous.exercises + record.exercises,
      reps: previous.reps + record.reps,
      holdSeconds: (previous.holdSeconds ?? 0) + (record.holdSeconds ?? 0),
      calories: previous.calories + record.calories,
      rounds: Math.max(previous.rounds, record.rounds),
      completed: previous.completed || record.completed,
      score: 0, musicTitle: null,
    } : { ...record, id: key, sessionIds: ids, score: 0, musicTitle: null })
  }
  return [...days.values()].sort((a, b) => b.createdAt - a.createdAt).slice(0, 90)
}
