import { describe, expect, it } from 'vitest'
import { createCoachState, updateFitnessCoach } from './fitnessCoach'
import { availableExercises, FITNESS_EXERCISES, type CoachMode } from './fitnessExercises'
import { generateSchedule } from './trainingSchedule'
import type { PoseLandmark } from './poseMath'

function pose(): PoseLandmark[] {
  const points = Array.from({ length: 33 }, () => ({ x: .5, y: .2, z: 0, visibility: .99, presence: .99 }))
  const set = (id: number, x: number, y: number) => { points[id] = { ...points[id], x, y } }
  for (const offset of [0, 1]) {
    const x = .4 + offset * .2, hip = .43 + offset * .14
    set(11 + offset, x, .3); set(13 + offset, x, .43); set(15 + offset, x, .56)
    set(23 + offset, hip, .55); set(25 + offset, hip, .73); set(27 + offset, hip, .91)
  }
  return points
}
function move(source: PoseLandmark[], updates: Record<number, [number, number]>) {
  const points = source.map((point) => ({ ...point }))
  for (const [key, [x, y]] of Object.entries(updates)) points[Number(key)] = { ...points[Number(key)], x, y }
  return points
}
const standing = pose()
const cases: Array<{ mode: CoachMode; base: PoseLandmark[]; peak: PoseLandmark[] }> = [
  { mode: 'arm-raise', base: standing, peak: move(standing, { 13: [.35, .18], 14: [.65, .18], 15: [.3, .06], 16: [.7, .06] }) },
  { mode: 'lateral-raise', base: standing, peak: move(standing, { 13: [.23, .3], 14: [.77, .3], 15: [.08, .3], 16: [.92, .3] }) },
  { mode: 'curl', base: standing, peak: move(standing, { 13: [.4, .44], 14: [.6, .44], 15: [.42, .32], 16: [.58, .32] }) },
  { mode: 'high-knees', base: standing, peak: move(standing, { 25: [.43, .5], 27: [.43, .7] }) },
  { mode: 'side-leg-raise', base: standing, peak: move(standing, { 25: [.25, .70], 27: [.1, .83] }) },
  { mode: 'squat', base: standing, peak: move(standing, { 23: [.4, .65], 24: [.54, .65], 25: [.56, .65], 26: [.7, .65], 27: [.56, .88], 28: [.7, .88] }) },
  { mode: 'pushup', base: move(standing, { 11: [.4, .24], 12: [.42, .24], 23: [.45, .55], 24: [.47, .55], 27: [.5, .86], 28: [.52, .86], 13: [.55, .24], 15: [.7, .24] }), peak: move(standing, { 11: [.4, .24], 12: [.42, .24], 23: [.45, .55], 24: [.47, .55], 27: [.5, .86], 28: [.52, .86], 13: [.55, .35], 15: [.6, .19] }) },
  { mode: 'bridge', base: move(standing, { 11: [.25, .65], 12: [.27, .65], 23: [.5, .70], 24: [.52, .70], 25: [.65, .52], 26: [.67, .52], 27: [.72, .85], 28: [.74, .85] }), peak: move(standing, { 11: [.25, .65], 12: [.27, .65], 23: [.47, .57], 24: [.49, .57], 25: [.65, .52], 26: [.67, .52], 27: [.72, .85], 28: [.74, .85] }) },
]
const plank = move(standing, { 11: [.25, .45], 12: [.27, .45], 23: [.53, .45], 24: [.55, .45], 25: [.7, .45], 26: [.72, .45], 27: [.86, .45], 28: [.88, .45] })

describe('camera exercise coach', () => {
  it.each(cases.filter(({ mode }) => ['arm-raise', 'lateral-raise', 'curl'].includes(mode)))('counts $mode with only shoulders, elbows and wrists in frame', ({ mode, base, peak }) => {
    let state = createCoachState(), timestamp = 1000
    for (const source of [...Array(6).fill(base), ...Array(6).fill(peak), ...Array(8).fill(base)]) {
      const landmarks = (source as PoseLandmark[]).map((p, id) => id >= 23 ? { ...p, visibility: .05, y: 1.2 } : { ...p })
      state = updateFitnessCoach(mode, state, { landmarks, timestamp, poseReady: true }); timestamp += 100
    }
    expect(state.reps, state.feedback).toBe(1)
  })
  it('counts repeated front-facing squats without requiring bent knees in the 2D projection or visible wrists', () => {
    let state = createCoachState(), timestamp = 1000
    const cropWrists = (p: PoseLandmark[]) => p.map((point, id) => [15, 16].includes(id) ? { ...point, visibility: .05 } : point)
    const base = cropWrists(standing)
    const peak = cropWrists(move(standing, { 11: [.4, .4], 12: [.6, .4], 23: [.43, .66], 24: [.57, .66], 25: [.43, .78], 26: [.57, .78] }))
    for (let cycle = 0; cycle < 3; cycle++) for (const landmarks of [...Array(6).fill(base), ...Array(6).fill(peak), ...Array(8).fill(base)]) {
      state = updateFitnessCoach('squat', state, { landmarks, timestamp, poseReady: true }); timestamp += 100
    }
    expect(state.reps, state.feedback).toBe(3)
  })
  it('does not count a front-facing squat from small vertical jitter or a whole-body camera shift', () => {
    for (const shift of [.02, .12]) {
      let state = createCoachState(), timestamp = 1000
      for (const landmarks of [...Array(6).fill(standing), ...Array(8).fill(standing.map(p => ({ ...p, y: p.y + shift }))), ...Array(8).fill(standing)]) {
        state = updateFitnessCoach('squat', state, { landmarks, timestamp, poseReady: true }); timestamp += 100
      }
      expect(state.reps).toBe(0)
    }
  })
  it.each(cases)('counts a complete $mode cycle once, and not while standing still', ({ mode, base, peak }) => {
    let state = createCoachState(), time = 1000
    for (const frame of [...Array(6).fill(base), ...Array(6).fill(peak), ...Array(8).fill(base)]) {
      state = updateFitnessCoach(mode, state, { landmarks: frame, timestamp: time, poseReady: true })
      time += 100
    }
    expect(state.reps, `${mode}: ${state.feedback}`).toBe(1)
    for (let i = 0; i < 20; i++) {
      state = updateFitnessCoach(mode, state, { landmarks: base, timestamp: time, poseReady: true }); time += 100
    }
    expect(state.reps).toBe(1)
  })
  it('does not count a partial raise or a cycle interrupted by loss of tracking', () => {
    let state = createCoachState(), time = 1000
    for (const landmarks of [...Array(5).fill(standing), ...Array(6).fill(cases[0].peak), [], ...Array(7).fill(standing)]) {
      state = updateFitnessCoach('arm-raise', state, { landmarks, timestamp: time, poseReady: landmarks.length === 33 }); time += 100
    }
    expect(state.reps).toBe(0)
    expect(state.phase).toBe('ready')
  })
  it('does not count jitter or an occluded wrist', () => {
    let state = createCoachState()
    const hidden = cases[0].peak.map((point, id) => ({ ...point, visibility: id === 15 ? .2 : .99 }))
    for (let i = 0; i < 30; i++) state = updateFitnessCoach('arm-raise', state, { landmarks: i < 6 ? standing : i % 2 ? hidden : cases[0].peak, timestamp: 1000 + i * 100, poseReady: true })
    expect(state.reps).toBe(0)
  })
  it('shows one sustained posture correction and corrects camera aspect ratio', () => {
    let state = createCoachState()
    const uneven = move(cases[0].peak, { 14: [.6, .43], 16: [.6, .56] })
    for (let i = 0; i < 10; i++) state = updateFitnessCoach('arm-raise', state, { landmarks: uneven, timestamp: 1000 + i * 100, poseReady: true })
    expect(state.warning).toBe(true)
    expect(state.feedback).toContain('同步')
    expect(state.reps).toBe(0)
    state = createCoachState()
    let timestamp = 1000
    for (const frame of [...Array(6).fill(standing), ...Array(6).fill(cases[0].peak), ...Array(6).fill(standing)]) {
      const wideCameraFrame = (frame as PoseLandmark[]).map((point) => ({ ...point, x: point.x / 1.5 }))
      state = updateFitnessCoach('arm-raise', state, { landmarks: wideCameraFrame, aspect: 1.5, timestamp, poseReady: true }); timestamp += 100
    }
    expect(state.reps).toBe(1)
  })
  it('accumulates plank seconds only with a visible stable body line, excluding long gaps', () => {
    let state = createCoachState()
    for (let i = 0; i <= 10; i++) state = updateFitnessCoach('plank', state, { landmarks: plank, timestamp: 1000 + i * 100, poseReady: true })
    expect(state.validSeconds).toBeCloseTo(1)
    state = updateFitnessCoach('plank', state, { landmarks: [], timestamp: 2100, poseReady: false })
    state = updateFitnessCoach('plank', state, { landmarks: plank, timestamp: 10000, poseReady: true })
    expect(state.validSeconds).toBeCloseTo(1)
    for (let i = 0; i < 8; i++) state = updateFitnessCoach('plank', state, { landmarks: move(plank, { 23: [.53, .6], 24: [.55, .6] }), timestamp: 10100 + i * 100, poseReady: true })
    expect(state.validSeconds).toBeCloseTo(1)
    expect(state.warning).toBe(true)
    expect(state.feedback).toContain('髋部')
  })
  it('requires alternating legs and does not count the same knee twice', () => {
    let state = createCoachState(), time = 1000
    for (let cycle = 0; cycle < 2; cycle++) for (const landmarks of [...Array(5).fill(standing), ...Array(6).fill(cases[3].peak), ...Array(7).fill(standing)]) {
      state = updateFitnessCoach('high-knees', state, { landmarks, timestamp: time, poseReady: true }); time += 100
    }
    expect(state.reps).toBe(1)
  })
  it('filters equipment and generates only available exercises', () => {
    expect(FITNESS_EXERCISES).toHaveLength(12)
    expect(availableExercises([])).toHaveLength(8)
    for (const equipment of [[], ['dumbbell'], ['band'], ['dumbbell', 'band']] as const) {
      const available = new Set(availableExercises([...equipment]).map((exercise) => exercise.id))
      const schedule = generateSchedule({ equipment: [...equipment] })
      expect(schedule.days.every((day) => day.exercises.every((exercise) => available.has(exercise.id)))).toBe(true)
    }
    expect(generateSchedule({ equipment: ['dumbbell'] }).days[0].exercises.some((exercise) => exercise.id === 'dumbbell-curl')).toBe(true)
  })
})

describe('comfortable counting ranges', () => {
  it('counts a front squat with ankles out of frame and moderate descent', () => {
    let state = createCoachState(), timestamp = 1000
    const crop = (p: PoseLandmark[]) => p.map((point, id) => id >= 27 ? { ...point, y: 1.1, visibility: .05 } : point)
    const peak = move(standing, { 11: [.4, .38], 12: [.6, .38], 23: [.43, .63], 24: [.57, .63], 25: [.43, .75], 26: [.57, .75] })
    for (const landmarks of [...Array(5).fill(crop(standing)), ...Array(5).fill(crop(peak)), ...Array(6).fill(crop(standing))]) {
      state = updateFitnessCoach('squat', state, { landmarks, timestamp, poseReady: true }); timestamp += 100
    }
    expect(state.reps, state.feedback).toBe(1)
  })
  it('counts using one clear arm while the other is occluded', () => {
    let state = createCoachState(), timestamp = 1000
    for (const source of [...Array(5).fill(standing), ...Array(5).fill(cases[0].peak), ...Array(6).fill(standing)]) {
      const landmarks = (source as PoseLandmark[]).map((point, id) => [12, 14, 16].includes(id) ? { ...point, visibility: .1 } : point)
      state = updateFitnessCoach('arm-raise', state, { landmarks, timestamp, poseReady: true }); timestamp += 100
    }
    expect(state.reps, state.feedback).toBe(1)
  })
})
