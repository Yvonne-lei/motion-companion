import { describe, expect, it } from 'vitest'
import {
  analyzePose,
  calculateAngle,
  normalizeLandmarks,
  smoothLandmarks,
  type PoseLandmark,
} from './poseMath'

const point = (x: number, y: number, visibility = 1): PoseLandmark => ({
  x,
  y,
  z: 0,
  visibility,
})

function standingPose() {
  const landmarks = Array.from({ length: 33 }, () => point(0.5, 0.5))
  landmarks[0] = point(0.5, 0.08)
  landmarks[11] = point(0.42, 0.25)
  landmarks[12] = point(0.58, 0.25)
  landmarks[13] = point(0.38, 0.43)
  landmarks[14] = point(0.62, 0.43)
  landmarks[15] = point(0.35, 0.61)
  landmarks[16] = point(0.65, 0.61)
  landmarks[23] = point(0.45, 0.52)
  landmarks[24] = point(0.55, 0.52)
  landmarks[25] = point(0.45, 0.72)
  landmarks[26] = point(0.55, 0.72)
  landmarks[27] = point(0.45, 0.92)
  landmarks[28] = point(0.55, 0.92)
  landmarks[29] = point(0.44, 0.95)
  landmarks[30] = point(0.56, 0.95)
  landmarks[31] = point(0.46, 0.97)
  landmarks[32] = point(0.54, 0.97)
  return landmarks
}

describe('pose geometry', () => {
  it('preserves joint angles between portrait, landscape and cropped video proportions', () => {
    const original = standingPose()
    const expected = analyzePose(original).angles
    for (const aspect of [.5625, 1.7778, .6667]) {
      const projected = original.map(p => ({ ...p, x: p.x / aspect }))
      expect(analyzePose(projected, aspect).angles).toEqual(expected)
    }
  })
  it('calculates a right angle', () => {
    expect(calculateAngle(point(1, 0), point(0, 0), point(0, 1))).toBe(90)
  })

  it('calculates a straight joint', () => {
    expect(calculateAngle(point(0, 0), point(0, 1), point(0, 2))).toBe(180)
  })

  it('normalizes coordinates around the hip center', () => {
    const normalized = normalizeLandmarks(standingPose())
    expect(normalized.landmarks[23].x).toBeLessThan(0)
    expect(normalized.landmarks[24].x).toBeGreaterThan(0)
    expect(normalized.landmarks[23].x).toBeCloseTo(
      -normalized.landmarks[24].x,
      5,
    )
    expect(normalized.center.x).toBeCloseTo(0.5)
  })

  it('smooths movement between frames', () => {
    const previous = [point(0, 0)]
    const current = [point(1, 1)]
    const smoothed = smoothLandmarks(current, previous, 0.5)
    expect(smoothed[0].x).toBeCloseTo(0.5)
    expect(smoothed[0].y).toBeCloseTo(0.5)
  })

  it('recognizes a centered full-body pose', () => {
    const analysis = analyzePose(standingPose())
    expect(analysis.isFullBodyVisible).toBe(true)
    expect(analysis.guidance).toBe('ready')
    expect(analysis.angles.leftKnee).toBeGreaterThan(170)
    expect(analysis.angles.rightKnee).toBeGreaterThan(170)
    expect(analysis.angles.torsoLean).toBeLessThan(3)
  })

  it('asks the user to step back when ankles are missing', () => {
    const landmarks = standingPose()
    landmarks[27].visibility = 0.1
    landmarks[28].visibility = 0.1
    expect(analyzePose(landmarks).guidance).toBe('step-back')
  })
})
