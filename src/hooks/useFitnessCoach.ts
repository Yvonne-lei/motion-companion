import { useEffect, useState } from 'react'
import { createCoachState, updateFitnessCoach } from '../lib/fitnessCoach'
import type { CoachMode } from '../lib/fitnessExercises'
import type { PoseLandmark } from '../lib/poseMath'

export function useFitnessCoach({ mode, landmarks, active, poseReady, aspect }: {
  mode: CoachMode; landmarks: PoseLandmark[]; active: boolean; poseReady: boolean; aspect: number
}) {
  const [state, setState] = useState(createCoachState)
  const [manualAdjustment, setManualAdjustment] = useState(0)
  useEffect(() => {
    if (active) return
    const frame = requestAnimationFrame(() => setState((previous) => ({ ...previous, phase: 'setup', candidate: '', tracking: false, lastTimestamp: 0 })))
    return () => cancelAnimationFrame(frame)
  }, [active])
  useEffect(() => {
    if (!active) return
    // Process every delivered inference result immediately. Scheduling another
    // animation frame here allowed the next result to cancel an unprocessed one.
    // oxlint-disable-next-line react/set-state-in-effect
    setState((previous) => updateFitnessCoach(mode, previous, {
      landmarks, poseReady, aspect, timestamp: performance.now(),
    }))
  }, [active, aspect, landmarks, mode, poseReady])
  const resetTraining = () => { setState(createCoachState()); setManualAdjustment(0) }
  return { ...state, autoReps: state.reps, reps: Math.max(0, state.reps + manualAdjustment),
    resetTraining, startTraining: resetTraining,
    adjustReps: (amount: number) => setManualAdjustment((current) => Math.max(-state.reps, current + amount)),
  }
}
