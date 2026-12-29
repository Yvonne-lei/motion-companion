import { describe, expect, it } from 'vitest'
import { addLocalDays, generateSchedule, scheduledSeconds, sessionMessage } from './trainingSchedule'
import { readableTrainingReport, recordsCsv } from './trainingBackup'

describe('training schedule', () => {
  it('creates the requested frequency, dates and alternating workouts with recovery days', () => {
    const result = generateSchedule({ weeks: '4', days: '3', level: '入门', focus: '核心' }, '2026-12-29')
    expect(result.days).toHaveLength(28)
    expect(result.days.at(-1)?.date).toBe('2027-01-25')
    for (let week = 0; week < 4; week++) expect(result.days.slice(week * 7, week * 7 + 7).filter((day) => day.kind === 'train')).toHaveLength(3)
    expect(new Set(result.days.filter((day) => day.kind === 'train').map((day) => day.title)).size).toBe(3)
    expect(result.days[0].exercises[0].id).toBe('plank')
    expect(result.days.filter((day) => day.kind === 'rest').every((day) => scheduledSeconds(day) === 0)).toBe(true)
  })
  it('calculates work, action rests and round rests without a trailing rest', () => {
    expect(scheduledSeconds({ date: '2026-01-01', kind: 'train', title: 'test', rounds: 2, exercises: [{ id: 'bridge', seconds: 25, rest: 20 }, { id: 'plank', seconds: 20, rest: 30 }] })).toBe(212)
    expect(addLocalDays('2028-02-28', 1)).toBe('2028-02-29')
  })
  it('does not call a short or partially completed session complete', () => {
    expect(sessionMessage(0, 6, 3).status).toBe('本段未完成一轮')
    expect(sessionMessage(2, 6, 3).status).toBe('本段未完成一轮')
    expect(sessionMessage(3, 6, 3).status).toBe('本段部分完成')
    expect(sessionMessage(6, 6, 3).status).toBe('完成本段安排')
  })
  it('exports readable Chinese text and UTF-8 spreadsheet headers even with no records', () => {
    expect(recordsCsv([])).toContain('日期')
    expect(recordsCsv([]).startsWith('\uFEFF')).toBe(true)
    const schedule = generateSchedule({ weeks: '2', days: '3' }, '2026-12-29')
    const report = readableTrainingReport([], schedule, new Date(2026, 11, 29).getTime())
    expect(report).toContain('暂无训练记录')
    expect(report).toContain('2026-12-29｜全身基础')
    expect(report).toContain('徒手深蹲：每轮 12 次')
  })
})
