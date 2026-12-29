import { describe, expect, it } from 'vitest'
import { FITNESS_EXERCISES, recommendedExerciseVolume, exerciseTargetReps } from './fitnessExercises'
import { generateSchedule, upgradeScheduleVolume, type TrainingSchedule } from './trainingSchedule'

const squat = FITNESS_EXERCISES.find(e => e.id === 'squat')!
const loaded = FITNESS_EXERCISES.find(e => e.id === 'dumbbell-squat')!
describe('training volume', () => {
  it('uses ability and resistance rather than converting old time limits to repetitions', () => {
    expect(recommendedExerciseVolume(squat, '入门')).toMatchObject({ reps: 12, rounds: 2 })
    expect(recommendedExerciseVolume(squat, '有一些基础')).toMatchObject({ reps: 15, rounds: 3 })
    expect(recommendedExerciseVolume(squat, '经常运动')).toMatchObject({ reps: 20, rounds: 3 })
    expect(recommendedExerciseVolume(loaded, '经常运动').reps).toBe(12)
    expect(exerciseTargetReps({ ...squat, workSeconds: 60 })).toBe(12)
    expect(exerciseTargetReps({ ...squat, targetReps: 17 })).toBe(17)
  })
  it('upgrades legacy defaults while preserving order, dates, past days and custom amounts', () => {
    const old: TrainingSchedule = { version: 1, startDate: '2026-12-28', weeks: 2, daysPerWeek: 3, days: [
      { date: '2026-12-28', title: 'past', kind: 'train', rounds: 2, exercises: [{ id: 'squat', seconds: 25, rest: 25, reps: 8 }] },
      { date: '2026-12-29', title: 'today', kind: 'train', rounds: 2, exercises: [{ id: 'bridge', seconds: 25, rest: 25, reps: 10 }, { id: 'squat', seconds: 25, rest: 40, reps: 17 }] },
    ] }
    const next = upgradeScheduleVolume(old, '有一些基础', '2026-12-29')
    expect(next.days[0]).toBe(old.days[0])
    expect(next.days[1].exercises.map(e => e.id)).toEqual(['bridge', 'squat'])
    expect(next.days[1].exercises[0]).toMatchObject({ reps: 15, rest: 60 })
    expect(next.days[1].exercises[1]).toMatchObject({ reps: 17, rest: 40, repSource: 'custom' })
    expect(next.days[1].rounds).toBe(3)
    expect(upgradeScheduleVolume(next, '入门', '2026-12-29')).toBe(next)
  })
  it('updates a chosen level without replacing exercises or manual targets', () => {
    const schedule = generateSchedule({ weeks: '2', level: '入门' }, '2026-12-29')
    schedule.days[0].exercises[0] = { ...schedule.days[0].exercises[0], reps: 9, repSource: 'custom' }
    const next = upgradeScheduleVolume(schedule, '经常运动', '2026-12-29', true)
    expect(next.days.map(d => d.exercises.map(e => e.id))).toEqual(schedule.days.map(d => d.exercises.map(e => e.id)))
    expect(next.days[0].exercises[0].reps).toBe(9)
    expect(next.days[0].exercises[1].reps).toBe(20)
    expect(next.days[0].rounds).toBe(3)
  })
})
