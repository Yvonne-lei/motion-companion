import { describe, expect, it } from 'vitest'
import { addDanceScoreSample, danceGrade, danceSessionAverage, emptyDanceScoreSession } from './danceSessionScoring'

describe('dance session results', () => {
  it('averages recognized time instead of using the last frame after playback stops', () => {
    let session = emptyDanceScoreSession()
    for (let i = 0; i < 10; i++) session = addDanceScoreSample(session, 90, .2)
    for (let i = 0; i < 5; i++) session = addDanceScoreSample(session, 60, .2)
    expect(danceSessionAverage(session)).toBe(80)
    expect(session.peak).toBe(90)
  })
  it('does not invent a score without enough valid recognition', () => {
    expect(danceSessionAverage(emptyDanceScoreSession())).toBeNull()
    expect(danceSessionAverage(addDanceScoreSample(emptyDanceScoreSession(), 95, .3))).toBeNull()
  })
  it('excludes invalid values and gaps instead of counting them as recognized time', () => {
    const session = addDanceScoreSample(emptyDanceScoreSession(), 85, .2)
    for (const [score, seconds] of [[90, 2], [NaN, .1], [50, 0], [90, Infinity]]) expect(addDanceScoreSample(session, score, seconds)).toBe(session)
  })
  it('keeps grade thresholds consistent with the displayed action score', () => {
    expect([null, 60, 70, 85, 95, 96].map(danceGrade)).toEqual(['—', 'B', 'A', 'S', 'S', 'SSS'])
  })
})
