import { describe, expect, it } from 'vitest'
import type { JointAngles } from './poseMath'
import { calculatePoseMotion, calculatePoseScore, calculateTrackedPoseScore, danceMatch } from './poseScoring'

const pose: JointAngles = {
  leftElbow: 80,
  rightElbow: 130,
  leftShoulder: 45,
  rightShoulder: 110,
  leftHip: 150,
  rightHip: 120,
  leftKnee: 165,
  rightKnee: 95,
  torsoLean: 12,
}

describe('pose scoring', () => {
  it('scores a matching upper-body crop and excludes hidden legs instead of scoring them as errors', () => {
    const full = Array.from({ length: 33 }, () => ({ x: .5, y: .5, z: 0, visibility: .99 }))
    const upper = full.map((p, id) => id >= 23 ? { ...p, y: 1.2, visibility: .01 } : p)
    const differentLegs = { ...pose, leftHip: 0, rightHip: 0, leftKnee: 0, rightKnee: 0 }
    expect(calculateTrackedPoseScore(differentLegs, pose, upper, full)).toBe(100)
    expect(calculateTrackedPoseScore(pose, pose, [], full)).toBeNull()
  })
  it('gives a perfect score to the same pose', () => {
    expect(calculatePoseScore(pose, pose)).toBe(100)
  })

  it('accepts a mirrored camera pose', () => {
    expect(calculatePoseScore(
      {
        ...pose,
        leftElbow: pose.rightElbow,
        rightElbow: pose.leftElbow,
        leftShoulder: pose.rightShoulder,
        rightShoulder: pose.leftShoulder,
        leftHip: pose.rightHip,
        rightHip: pose.leftHip,
        leftKnee: pose.rightKnee,
        rightKnee: pose.leftKnee,
      },
      pose,
    )).toBe(100)
  })

  it('reduces the score for a clearly different pose', () => {
    expect(calculatePoseScore(
      Object.fromEntries(
        Object.entries(pose).map(([key, value]) => [key, value + 55]),
      ) as unknown as JointAngles,
      pose,
    )).toBeLessThan(70)
  })

  it('detects whether the user is moving between frames', () => {
    expect(calculatePoseMotion(pose, pose)).toBe(0)
    expect(calculatePoseMotion(
      { ...pose, leftElbow: pose.leftElbow + 18, rightKnee: pose.rightKnee - 18 },
      pose,
    )).toBe(4)
  })
})

describe('dance accuracy regressions', () => {
  const landmarks = Array.from({ length: 33 }, () => ({ x: .5, y: .5, z: 0, visibility: .99, presence: .99 }))
  const reference = { angles: pose, landmarks }
  it('does not let matching legs mask wrong arm poses', () => {
    const wrongArms = { ...pose, leftElbow: 175, rightElbow: 175, leftShoulder: 5, rightShoulder: 5 }
    expect(danceMatch({ angles: wrongArms, landmarks }, reference)).toBeLessThan(65)
  })
  it('requires matching direction and amplitude during the same movement segment', () => {
    const previous = { angles: { ...pose, leftShoulder: 10, rightShoulder: 75 }, landmarks }
    expect(danceMatch(reference, reference, previous, previous)).toBe(100)
    expect(danceMatch(reference, reference, reference, previous)).toBeLessThan(65)
    const opposite = { angles: { ...pose, leftShoulder: 80, rightShoulder: 145 }, landmarks }
    expect(danceMatch(reference, reference, opposite, previous)).toBeLessThan(65)
  })
  it('does not mistake similar joint angles for the correct limb direction', () => {
    const down = landmarks.map(p => ({ ...p }))
    for (const side of [0, 1]) {
      down[11 + side] = { ...down[11 + side], x: .35 + side * .3, y: .3 }
      down[13 + side] = { ...down[13 + side], x: .35 + side * .3, y: .5 }
      down[15 + side] = { ...down[15 + side], x: .35 + side * .3, y: .7 }
    }
    const up = down.map((p, id) => [13, 14, 15, 16].includes(id) ? { ...p, y: .6 - p.y } : p)
    expect(danceMatch({ angles: pose, landmarks: down }, { angles: pose, landmarks: up })).toBeLessThan(80)
  })
})
