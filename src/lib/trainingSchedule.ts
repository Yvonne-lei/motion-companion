import { localDateKey, type WorkoutRecord } from './dailyTraining'
import { FITNESS_EXERCISES, exerciseTargetReps, recommendedExerciseVolume, ROUND_REST_SECONDS, type Equipment, type ExerciseId } from './fitnessExercises'
export type { ExerciseId } from './fitnessExercises'

export const SCHEDULE_KEY = 'motion-vision-training-schedule-v1'
export const EXERCISE_NAMES = Object.fromEntries(FITNESS_EXERCISES.map((exercise) => [exercise.id, exercise.name])) as Record<ExerciseId, string>
export type ScheduledExercise = { id: ExerciseId; seconds: number; rest: number; reps?: number; repSource?: 'custom' | 'recommended' }
export type TrainingDay = {
  date: string; title: string; kind: 'train' | 'rest'; rounds: number; exercises: ScheduledExercise[]
}
export type TrainingSchedule = { version: 1; volumeVersion?: 2; startDate: string; weeks: number; daysPerWeek: number; days: TrainingDay[] }
export type ScheduleProfile = { weeks?: string; days?: string; level?: string; focus?: string; equipment?: Equipment[] }

export function addLocalDays(dateKey: string, amount: number): string {
  const [year, month, day] = dateKey.split('-').map(Number)
  return localDateKey(new Date(year, month - 1, day + amount, 12).getTime())
}

const TYPES: Array<{ title: string; ids: ExerciseId[] }> = [
  { title: '全身基础', ids: ['squat', 'arm-raise', 'bridge', 'plank'] },
  { title: '臀腿与核心', ids: ['bridge', 'side-leg-raise', 'squat', 'plank'] },
  { title: '轻量活力', ids: ['high-knees', 'lateral-raise', 'wall-pushup', 'arm-raise'] },
]

export function generateSchedule(profile: ScheduleProfile, startDate = localDateKey()): TrainingSchedule {
  const weeks = Math.min(24, Math.max(2, Math.round(Number(profile.weeks) || 8)))
  const frequency = Math.min(6, Math.max(2, Math.round(Number(profile.days) || 3)))
  const trainingOffsets = new Set(Array.from({ length: frequency }, (_, i) => Math.floor(i * 7 / frequency)))
  let trainingNumber = 0
  const days: TrainingDay[] = Array.from({ length: weeks * 7 }, (_, i) => {
    const date = addLocalDays(startDate, i)
    if (!trainingOffsets.has(i % 7)) return { date, title: '休息与恢复', kind: 'rest', rounds: 0, exercises: [] }
    const template = TYPES[trainingNumber++ % TYPES.length]
    const ids = [...template.ids]
    const equipment = profile.equipment ?? []
    if (equipment.includes('dumbbell')) {
      if (template.title === '全身基础') ids.splice(1, 1, 'dumbbell-curl')
      if (template.title === '轻量活力') ids.splice(1, 1, 'dumbbell-lateral')
      if (profile.level === '经常运动' && template.title === '臀腿与核心') ids.splice(ids.indexOf('squat'), 1, 'dumbbell-squat')
    }
    if (equipment.includes('band')) {
      if (template.title === '全身基础' && !equipment.includes('dumbbell')) ids.splice(1, 1, 'band-curl')
      if (template.title === '轻量活力') ids.splice(3, 1, 'band-curl')
    }
    const preferred: Partial<Record<string, ExerciseId>> = { '腿部与臀部': 'bridge', 核心: 'plank', 上肢: 'wall-pushup' }
    const first = preferred[profile.focus ?? '']
    if (first && ids.includes(first)) ids.splice(0, ids.length, first, ...ids.filter((id) => id !== first))
    const volume = recommendedExerciseVolume({ coach: 'squat' }, profile.level)
    return {
      date, title: template.title, kind: 'train', rounds: volume.rounds,
      exercises: ids.map((id) => {
        const exercise = FITNESS_EXERCISES.find(item => item.id === id)!
        const target = recommendedExerciseVolume(exercise, profile.level)
        return { id, seconds: target.seconds, rest: target.rest, repSource: 'recommended' as const, ...(id === 'plank' ? {} : { reps: target.reps }) }
      }),
    }
  })
  return { version: 1, volumeVersion: 2, startDate, weeks, daysPerWeek: frequency, days }
}

// Upgrade old generated amounts while retaining dates, action order and edits.
// Legacy reps matching the old formula cannot be distinguished from an identical
// manual edit. New calendar edits are explicitly marked custom.
export function upgradeScheduleVolume(schedule: TrainingSchedule, level = '入门', today = localDateKey(), force = false): TrainingSchedule {
  if (schedule.volumeVersion === 2 && !force) return schedule
  const legacy: Record<string, number> = { squat: 8, bridge: 10, pushup: 8, plank: 0, 'high-knees': 24, 'arm-raise': 10, 'lateral-raise': 10, 'side-leg-raise': 12, curl: 10 }
  return { ...schedule, volumeVersion: 2, days: schedule.days.map(day => {
    if (day.date < today || day.kind === 'rest') return day
    return { ...day, rounds: force && day.rounds !== 1 ? recommendedExerciseVolume({ coach: 'squat' }, level).rounds : Math.max(day.rounds, recommendedExerciseVolume({ coach: 'squat' }, level).rounds), exercises: day.exercises.map(item => {
      const exercise = FITNESS_EXERCISES.find(exercise => exercise.id === item.id)!
      const oldTarget = Math.round(legacy[exercise.coach] * item.seconds / 25)
      const custom = item.repSource === 'custom' || item.repSource !== 'recommended' && item.reps !== undefined && item.reps !== oldTarget
      if (custom) return { ...item, repSource: 'custom' as const }
      const target = recommendedExerciseVolume(exercise, level)
      return { ...item, seconds: exercise.coach === 'plank' && item.repSource !== 'recommended' ? item.seconds : target.seconds,
        rest: [20, 25, 30].includes(item.rest) ? target.rest : item.rest,
        reps: exercise.coach === 'plank' ? undefined : target.reps, repSource: 'recommended' as const }
    }) }
  }) }
}

export function readSchedule(): TrainingSchedule | null {
  try {
    const value: TrainingSchedule = JSON.parse(localStorage.getItem(SCHEDULE_KEY) ?? 'null')
    if (value?.version !== 1 || !Array.isArray(value.days) || value.days.length < 7 || value.days.length > 168) return null
    if (!value.days.every((day) => /^\d{4}-\d{2}-\d{2}$/.test(day.date)
      && ['train', 'rest'].includes(day.kind) && Number.isInteger(day.rounds) && day.rounds >= 0 && day.rounds <= 3
      && Array.isArray(day.exercises) && (day.kind === 'rest' || (day.rounds > 0 && day.exercises.length > 0))
      && day.exercises.every((exercise) => Object.hasOwn(EXERCISE_NAMES, exercise.id)
        && Number.isFinite(exercise.seconds) && exercise.seconds >= 15 && exercise.seconds <= 60
        && (exercise.reps === undefined || Number.isInteger(exercise.reps) && exercise.reps >= 1 && exercise.reps <= 100)
        && Number.isFinite(exercise.rest) && exercise.rest >= 15 && exercise.rest <= 60))) return null
    return value
  } catch { return null }
}

export function scheduledSeconds(day: TrainingDay): number {
  if (day.kind === 'rest') return 0
  const work = day.exercises.reduce((sum, exercise) => sum + (exercise.id === 'plank' ? exercise.seconds : exerciseTargetReps({ ...FITNESS_EXERCISES.find(item => item.id === exercise.id)!, workSeconds: exercise.seconds, targetReps: exercise.reps }) * (exercise.id === 'high-knees' ? 1 : 3)), 0)
  const rests = day.exercises.slice(0, -1).reduce((sum, exercise) => sum + exercise.rest, 0)
  return day.rounds * (work + rests) + Math.max(0, day.rounds - 1) * ROUND_REST_SECONDS
}

export function sessionMessage(completed: number, total: number, perRound: number) {
  if (completed >= total && total > 0) return { title: '这次安排已完成', detail: '辛苦了，给身体一点恢复的时间。', status: '完成本段安排' }
  if (completed < perRound) return { title: '先到这里，也很好', detail: '这一轮还没做完，已练的部分会为你留下记录。准备好后，可以再开始一段。', status: '本段未完成一轮' }
  return { title: '今天先练到这里', detail: '这次安排还没全部完成，已经练过的部分都算数。先休息一下吧。', status: '本段部分完成' }
}

export function dailyRecordStatus(record: WorkoutRecord): string {
  return record.completed ? '已完成一次安排' : record.exercises === 0 ? '起步记录 · 尚未完成动作组' : '已练一部分 · 计划未完成'
}
