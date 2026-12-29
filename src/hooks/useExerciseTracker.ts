import { useEffect, useState } from 'react'
import {
  createExerciseTrackerState,
  updateExerciseTracker,
  type ExerciseType,
} from '../lib/exerciseTracker'
import type { JointAngles } from '../lib/poseMath'

type ExerciseTrackerOptions = {
  type: ExerciseType
  angles: JointAngles
  poseReady: boolean
  cameraActive: boolean
}

export function useExerciseTracker({
  type,
  angles,
  poseReady,
  cameraActive,
}: ExerciseTrackerOptions) {
  const [isTraining, setIsTraining] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [tracker, setTracker] = useState(createExerciseTrackerState)

  useEffect(() => {
    if (!isTraining || !cameraActive) return

    const frame = requestAnimationFrame(() => {
      setTracker((current) =>
        updateExerciseTracker(type, current, {
          angles,
          poseReady,
          timestamp: performance.now(),
        }),
      )
    })
    return () => cancelAnimationFrame(frame)
  }, [angles, cameraActive, isTraining, poseReady, type])

  useEffect(() => {
    if (!isTraining || !cameraActive) return
    const interval = window.setInterval(() => {
      setElapsedSeconds((current) => current + 1)
    }, 1000)
    return () => window.clearInterval(interval)
  }, [cameraActive, isTraining])

  const startTraining = () => {
    setTracker(createExerciseTrackerState())
    setElapsedSeconds(0)
    setIsTraining(true)
  }

  const resetTraining = () => {
    setTracker(createExerciseTrackerState())
    setElapsedSeconds(0)
    setIsTraining(false)
  }

  return {
    ...tracker,
    isTraining,
    elapsedSeconds,
    startTraining,
    resetTraining,
  }
}
