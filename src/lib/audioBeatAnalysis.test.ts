import { describe, expect, it } from 'vitest'
import { detectBeatTimes } from './audioBeatAnalysis'

describe('detectBeatTimes', () => {
  it('finds a stable beat grid from regular pulses', () => {
    const sampleRate = 8000
    const duration = 12
    const samples = new Float32Array(sampleRate * duration)

    for (let time = 0.5; time < duration; time += 0.5) {
      const start = Math.round(time * sampleRate)
      for (let offset = 0; offset < 120; offset += 1) {
        samples[start + offset] = 0.9 * (1 - offset / 120)
      }
    }

    const beats = detectBeatTimes(samples, sampleRate, duration)
    expect(beats.length).toBeGreaterThan(16)
    const intervals = beats.slice(1).map((beat, index) => beat - beats[index])
    const averageInterval = intervals.reduce((sum, value) => sum + value, 0) / intervals.length
    expect(averageInterval).toBeCloseTo(0.5, 1)
  })
})
