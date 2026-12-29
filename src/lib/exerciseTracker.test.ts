import { describe, expect, it } from 'vitest'
import {
  createExerciseTrackerState,
  updateExerciseTracker,
  type ExerciseType,
} from './exerciseTracker'
import type { JointAngles } from './poseMath'

const baseAngles: JointAngles = {
  leftElbow: 175,
  rightElbow: 175,
  leftShoulder: 10,
  rightShoulder: 10,
  leftHip: 170,
  rightHip: 170,
  leftKnee: 175,
  rightKnee: 175,
  torsoLean: 5,
}

function runSamples(
  type: ExerciseType,
  samples: Partial<JointAngles>[],
) {
  return samples.reduce(
    (state, angles, index) =>
      updateExerciseTracker(type, state, {
        angles: { ...baseAngles, ...angles },
        poseReady: true,
        timestamp: 1000 + index * 200,
      }),
    createExerciseTrackerState(),
  )
}

describe('exercise tracker', () => {
  it('counts one complete squat', () => {
    const state = runSamples('squat', [
      {}, {}, {},
      { leftKnee: 140, rightKnee: 140 },
      { leftKnee: 108, rightKnee: 108, leftHip: 120, rightHip: 120 },
      { leftKnee: 105, rightKnee: 105, leftHip: 118, rightHip: 118 },
      { leftKnee: 130, rightKnee: 130 },
      {}, {}, {},
    ])
    expect(state.reps).toBe(1)
    expect(state.phase).toBe('standing')
  })

  it('does not count a shallow squat', () => {
    const state = runSamples('squat', [
      {}, {}, {},
      { leftKnee: 140, rightKnee: 140 },
      { leftKnee: 128, rightKnee: 128 },
      {}, {}, {},
    ])
    expect(state.reps).toBe(0)
  })

  it('rejects a squat with excessive torso lean', () => {
    const state = runSamples('squat', [
      {}, {}, {},
      { leftKnee: 140, rightKnee: 140, torsoLean: 38 },
    ])
    expect(state.feedback).toContain('躯干')
    expect(state.reps).toBe(0)
  })

  it('counts one complete arm raise', () => {
    const state = runSamples('arm-raise', [
      {}, {}, {},
      { leftShoulder: 60, rightShoulder: 60 },
      { leftShoulder: 155, rightShoulder: 155 },
      { leftShoulder: 160, rightShoulder: 160 },
      { leftShoulder: 120, rightShoulder: 120 },
      {}, {}, {},
    ])
    expect(state.reps).toBe(1)
    expect(state.phase).toBe('lowered')
  })

  it('does not count an incomplete arm raise', () => {
    const state = runSamples('arm-raise', [
      {}, {}, {},
      { leftShoulder: 60, rightShoulder: 60 },
      { leftShoulder: 120, rightShoulder: 120 },
      {}, {}, {},
    ])
    expect(state.reps).toBe(0)
  })

  it('pauses progression when the pose is not ready', () => {
    const initial = createExerciseTrackerState()
    const state = updateExerciseTracker('squat', initial, {
      angles: baseAngles,
      poseReady: false,
      timestamp: 1000,
    })
    expect(state.phase).toBe('setup')
    expect(state.feedback).toContain('全身')
  })
})
