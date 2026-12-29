import { describe, expect, it } from 'vitest'
import {
  calculateRhythmScore,
  createBeginnerBeatChart,
  findBeatHit,
  judgeBeatOffset,
} from './beatScoring'

describe('beat scoring', () => {
  it('uses forgiving timing windows for camera-based steps', () => {
    expect(judgeBeatOffset(90)).toBe('perfect')
    expect(judgeBeatOffset(-180)).toBe('great')
    expect(judgeBeatOffset(320)).toBe('good')
    expect(judgeBeatOffset(500)).toBe('miss')
  })

  it('creates an alternating beginner chart inside the video duration', () => {
    const chart = createBeginnerBeatChart(8)
    expect(chart.length).toBeGreaterThan(3)
    expect(chart[0]).toMatchObject({ target: 'leftFoot', hitTime: 3.75 })
    expect(chart.at(-1)?.hitTime).toBeLessThan(7.5)
  })

  it('matches a landing to the closest unjudged note in the same lane', () => {
    const chart = createBeginnerBeatChart(8)
    const hit = findBeatHit(chart, new Set(), 'leftFoot', 3.84)
    expect(hit?.note.id).toBe(0)
    expect(hit?.judgment).toBe('perfect')
    expect(findBeatHit(chart, new Set([0]), 'leftFoot', 3.84)).toBeNull()
  })

  it('calculates rhythm accuracy from all judged notes including misses', () => {
    expect(calculateRhythmScore(240, 3)).toBe(80)
    expect(calculateRhythmScore(0, 0)).toBe(0)
  })
})
