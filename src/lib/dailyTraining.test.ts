import { describe, expect, it } from 'vitest'
import { dailyQuote, localDateKey, mergeDailyWorkouts, type WorkoutRecord } from './dailyTraining'

const record = (id: string, date: Date): WorkoutRecord => ({
  id, createdAt: date.getTime(), completed: false, rounds: 1, exercises: 2,
  reps: 4, duration: 60, calories: 5, bodyFeeling: '刚刚好', score: 90, musicTitle: null,
})

describe('daily training', () => {
  it('uses the local day and keeps the quote stable throughout it', () => {
    expect(localDateKey(new Date(2026, 0, 2, 0, 1).getTime())).toBe('2026-01-02')
    expect(dailyQuote(new Date(2026, 0, 2, 0).getTime())).toBe(dailyQuote(new Date(2026, 0, 2, 23).getTime()))
    expect(dailyQuote(new Date(2026, 0, 2).getTime())).not.toBe(dailyQuote(new Date(2026, 0, 3).getTime()))
  })
  it('merges morning and evening, keeps tomorrow separate, and tolerates repeated saves', () => {
    const morning = record('a', new Date(2026, 0, 2, 9))
    const evening = { ...record('b', new Date(2026, 0, 2, 20)), completed: true }
    const tomorrow = record('c', new Date(2026, 0, 3, 9))
    const result = mergeDailyWorkouts([morning, evening, tomorrow])
    expect(result).toHaveLength(2)
    expect(result[1]).toMatchObject({ duration: 120, exercises: 4, completed: true, score: 0 })
    expect(mergeDailyWorkouts([...result, evening])).toEqual(result)
  })
  it('ignores empty or malformed records', () => {
    expect(mergeDailyWorkouts([{ ...record('a', new Date()), duration: NaN }])).toEqual([])
  })
})
